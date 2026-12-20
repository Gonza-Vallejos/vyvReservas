require('dotenv').config();

// Validación de configuración obligatoria: mejor no arrancar que arrancar inseguro.
(() => {
  const faltantes = ['JWT_SECRET', 'DATABASE_URL'].filter((k) => !process.env[k]);
  if (faltantes.length) {
    console.error(`❌ Faltan variables de entorno obligatorias: ${faltantes.join(', ')}`);
    process.exit(1);
  }
  if (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32) {
    console.error('❌ JWT_SECRET es demasiado corto para producción (mínimo 32 caracteres).');
    process.exit(1);
  }
  if (process.env.ALLOW_MOCK_PAYMENTS === 'true' && process.env.NODE_ENV === 'production') {
    console.warn('⚠️  ALLOW_MOCK_PAYMENTS=true se ignora en producción.');
  }
})();

const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const logger = require('morgan');
const cors = require('cors');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const { sendError } = require('./utils/responseHandler');
const { randomUUID } = require('crypto');
const appLogger = require('./utils/logger');

const { SESSION_COOKIE_NAME } = require('./utils/sessionCookie');

const app = express();

// Cantidad de proxies delante de la app (para que req.ip sea la IP real del cliente y los
// rate limits sean por usuario). Render = 1. Si la web llega por el rewrite de Vercel
// (Vercel → Render) son 2: configurar TRUST_PROXY_HOPS=2.
app.set('trust proxy', Math.max(0, parseInt(process.env.TRUST_PROXY_HOPS, 10) || 1));

// Database Connection
const db = require('./models');

// Middlewares
const { generalLimiter, paymentLimiter } = require('./middlewares/rateLimiters');

const normalizeOrigin = (value) => {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

const allowedOrigins = new Set([
  process.env.FRONTEND_URL,
  ...(process.env.CORS_ORIGIN || '').split(','),
  ...(process.env.NODE_ENV === 'production' ? [] : [
    'http://localhost:5173',
    'http://localhost:3000',
  ]),
].map((origin) => origin?.trim())
  .filter((origin) => origin && origin !== '*')
  .map(normalizeOrigin)
  .filter(Boolean));

// Cookies de sesión requieren orígenes explícitos; no se habilita CORS wildcard.
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(normalizeOrigin(origin))) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Session-Auth'],
  credentials: true,
}));

// Helmet para headers de seguridad
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
    },
  },
}));

app.use(generalLimiter);
if (process.env.NODE_ENV !== 'production') app.use(logger('dev'));
app.use((req, res, next) => {
  req.requestId = randomUUID();
  const startedAt = Date.now();

  res.on('finish', () => {
    appLogger.info('http_request', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
      userId: req.usuario?.id,
      perfil: req.usuario?.perfil,
    });
  });

  next();
});
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(cookieParser());
app.use((req, res, next) => {
  const unsafeMethod = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  const hasCookieSession = Boolean(req.cookies?.[SESSION_COOKIE_NAME]);
  const isCookieLogin = req.get('X-Session-Auth') === 'cookie';

  // Verifica el origen en peticiones mutables autenticadas por cookie (CSRF).
  if (!unsafeMethod || req.headers.authorization || (!hasCookieSession && !isCookieLogin)) {
    return next();
  }

  const originHeader = req.get('Origin');
  const refererHeader = req.get('Referer');
  const requestOrigin = normalizeOrigin(originHeader || refererHeader);
  if (!requestOrigin || !allowedOrigins.has(requestOrigin)) {
    return sendError(res, 'Origen no autorizado', 403);
  }
  next();
});
app.use(express.static(path.join(__dirname, 'public')));

// Swagger Documentation
const openapiV1 = require('./config/openapi.v1');
app.get('/api-docs.json', (req, res) => res.json(openapiV1));
app.use('/api-docs', swaggerUi.serveFiles(openapiV1), swaggerUi.setup(openapiV1));

// Healthcheck (Render / monitoreo): verifica también la base de datos.
app.get('/health', async (req, res) => {
  try {
    await db.sequelize.authenticate();
    res.json({ status: 'ok', db: 'ok', uptime: Math.round(process.uptime()) });
  } catch (error) {
    res.status(503).json({ status: 'error', db: 'unreachable' });
  }
});

app.get('/', (req, res) => res.json({ name: 'V&V Reservas API', version: 'v1', base: '/api/v1', docs: '/api-docs' }));

// API v1
// Respuestas de la API con datos privados: sin caché ni 304 (la app de Android
// podía quedarse con datos viejos o con un cuerpo vacío).
app.set('etag', false);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api/v1', require('./routes/v1'));

// Mercado Pago sigue notificando a la URL que quedó grabada en las preferencias ya creadas
// (y a la configurada en su panel). Solo se mantiene el webhook; el resto de la API vieja no existe.
const pagoController = require('./controllers/pagoController');
app.post('/api/pagos/webhook', paymentLimiter, pagoController.webhook);
app.get('/api/pagos/ipn', paymentLimiter, pagoController.webhook);

// Tareas programadas (cron externo, cada hora): recordatorios de viaje y de pago.
// Protegido con CRON_SECRET; no forma parte de la API pública.
const { requireCronSecret } = require('./middlewares/cronAuth');
const { cronLimiter } = require('./middlewares/rateLimiters');
app.post('/internal/recordatorios', cronLimiter, requireCronSecret, async (req, res) => {
  try {
    const recordatorioService = require('./services/recordatorioService');
    res.json({ success: true, data: await recordatorioService.ejecutar() });
  } catch (error) {
    sendError(res, 'Error al enviar los recordatorios', 500, error);
  }
});

// 404 Handler
app.use((req, res) => {
  appLogger.warn('route_not_found', {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
  });
  sendError(res, 'Recurso no encontrado', 404);
});

// Global Error Handler
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  (status >= 500 ? appLogger.error : appLogger.warn)('unhandled_error', {
    requestId: req.requestId,
    status,
    ...appLogger.errorDetails(err),
  });
  // En producción no se exponen mensajes internos de errores 5xx.
  const message = status >= 500 && process.env.NODE_ENV === 'production'
    ? 'Error interno del servidor'
    : (err.message || 'Error interno del servidor');
  sendError(res, message, status, err);
});

module.exports = app;

// Servidor: solo cuando se ejecuta directamente (no al importarlo en tests).
if (require.main === module) {
  db.sequelize.authenticate()
    .then(() => appLogger.info('db_connected'))
    .catch((error) => appLogger.error('db_connection_failed', appLogger.errorDetails(error)));

  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, () => {
    console.log(`🚀 Servidor escuchando en el puerto ${port}`);
    console.log(`📄 Documentación: http://localhost:${port}/api-docs`);
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') console.error(`El puerto ${port} ya está en uso`);
    else console.error(error);
    process.exit(1);
  });

  // Apagado ordenado: Render envía SIGTERM en cada deploy.
  const shutdown = (signal) => {
    appLogger.info('shutdown_started', { signal });
    server.close(async () => {
      await db.sequelize.close().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
