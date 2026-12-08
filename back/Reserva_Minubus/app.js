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
const swaggerSpecs = require('./config/swagger');
const { sendError } = require('./utils/responseHandler');
const { randomUUID } = require('crypto');
const appLogger = require('./utils/logger');

const { SESSION_COOKIE_NAME } = require('./utils/sessionCookie');

// Routers
const indexRouter = require('./routes/index');
const authRoutes = require('./routes/auth');
const usuariosRouter = require('./routes/usuario');
const empresaRouter = require('./routes/empresa');
const medioTransporteRouter = require('./routes/medioTransporte');
const reservaRouter = require('./routes/reserva');
const ventasRouter = require('./routes/ventas');
const viajesRouter = require('./routes/viajes');
const detalleVentaRouter = require('./routes/detalleVenta');
const ubicacionRouter = require('./routes/ubicacion');
const usuarioEmpresaRouter = require('./routes/usuarioEmpresa');
const reportesRouter = require('./routes/reportes');
const pagosRouter = require('./routes/pagos');

const app = express();

// Trust proxy requerido para Render/Heroku/proxies inversos
app.set('trust proxy', 1);

// Database Connection
const db = require('./models');

// Middlewares
const { generalLimiter, authLimiter, paymentLimiter } = require('./middlewares/rateLimiters');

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
app.use('/api-docs/legacy', swaggerUi.serveFiles(swaggerSpecs), swaggerUi.setup(swaggerSpecs));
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

// API v1 (actual)
app.use('/api/v1', require('./routes/v1'));

// API sin versión: OBSOLETA. Se mantiene mientras la web y la app migran a /api/v1.
// Ver docs/MIGRACION_FRONTEND.md.
const deprecated = (req, res, next) => {
  res.setHeader('Deprecation', 'true');
  res.setHeader('Link', '</api-docs>; rel="successor-version"');
  next();
};
app.use('/', indexRouter);
app.use('/api/auth', deprecated, authLimiter, authRoutes);
app.use('/api/usuarios', deprecated, usuariosRouter);
app.use('/api/empresa', deprecated, empresaRouter);
app.use('/api/medio-transporte', deprecated, medioTransporteRouter);
app.use('/api/reserva', deprecated, reservaRouter);
app.use('/api/ventas', deprecated, ventasRouter);
app.use('/api/viajes', deprecated, viajesRouter);
app.use('/api/detalle-venta', deprecated, detalleVentaRouter);
app.use('/api/ubicacion', deprecated, ubicacionRouter);
app.use('/api/usuario-empresa', deprecated, usuarioEmpresaRouter);
app.use('/api/reportes', deprecated, reportesRouter);
app.use('/api/pagos', deprecated, paymentLimiter, pagosRouter);

// Rutas sin prefijo /api (app móvil vieja). OBSOLETAS.
app.use('/auth', deprecated, authLimiter, authRoutes);
app.use('/viajes', deprecated, viajesRouter);
app.use('/reserva', deprecated, reservaRouter);
app.use('/ubicacion', deprecated, ubicacionRouter);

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
