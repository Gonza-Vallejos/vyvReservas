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
const rateLimit = require('express-rate-limit');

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
db.sequelize.authenticate()
  .then(() => console.log('✅ Conexión a la base de datos exitosa'))
  .catch((error) => console.error('❌ Error al conectar con la base de datos:', error));

// Middlewares
// Rate limiting general (ajustado para SPA donde una sola pantalla realiza múltiples peticiones concurrentes)
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 2000, // 2000 requests por IP cada 15 min (suficiente para navegación SPA fluida)
  skip: (req) => req.method === 'OPTIONS', // No contar peticiones preflight CORS
  message: { success: false, message: 'Demasiadas solicitudes, intenta más tarde', code: 'RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiting para auth (protege contra ataques de fuerza bruta en login)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30, // 30 intentos fallidos por ventana
  skipSuccessfulRequests: true, // No penalizar los inicios de sesión exitosos
  message: { success: false, message: 'Demasiados intentos fallidos de login, intenta más tarde', code: 'AUTH_RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiting para pagos
const paymentLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minuto
  max: 60, // 60 requests por minuto
  message: { success: false, message: 'Demasiadas solicitudes de pago', code: 'PAYMENT_RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
});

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
app.use(logger('dev'));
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
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpecs));

// API Routes
app.use('/', indexRouter);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/empresa', empresaRouter);
app.use('/api/medio-transporte', medioTransporteRouter);
app.use('/api/reserva', reservaRouter);
app.use('/api/ventas', ventasRouter);
app.use('/api/viajes', viajesRouter);
app.use('/api/detalle-venta', detalleVentaRouter);
app.use('/api/ubicacion', ubicacionRouter);
app.use('/api/usuario-empresa', usuarioEmpresaRouter);
app.use('/api/reportes', reportesRouter);
app.use('/api/pagos', paymentLimiter, pagosRouter);

// Deprecated: rutas sin prefijo /api (solo para backwards compatibility con app móvil)
// Si la app móvil se actualiza, eliminar estas líneas
app.use('/auth', authLimiter, authRoutes);
app.use('/viajes', viajesRouter);
app.use('/reserva', reservaRouter);
app.use('/ubicacion', ubicacionRouter);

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
  appLogger.error('unhandled_error', {
    requestId: req.requestId,
    ...appLogger.errorDetails(err),
  });
  const status = err.status || err.statusCode || 500;
  // En producción no se exponen mensajes internos de errores 5xx.
  const message = status >= 500 && process.env.NODE_ENV === 'production'
    ? 'Error interno del servidor'
    : (err.message || 'Error interno del servidor');
  sendError(res, message, status, err);
});

// Server Configuration
const port = process.env.PORT || '3000';
app.set('port', port);

const server = app.listen(port, () => {
  console.log(`🚀 Server is listening on port ${port}`);
  console.log(`📄 Swagger documentation available at http://localhost:${port}/api-docs`);
});

// Server Error Handling
server.on('error', (error) => {
  if (error.syscall !== 'listen') throw error;
  const bind = typeof port === 'string' ? 'Pipe ' + port : 'Port ' + port;
  switch (error.code) {
    case 'EACCES':
      console.error(`${bind} requiere privilegios elevados`);
      process.exit(1);
      break;
    case 'EADDRINUSE':
      console.error(`${bind} ya está en uso`);
      process.exit(1);
      break;
    default:
      throw error;
  }
});
