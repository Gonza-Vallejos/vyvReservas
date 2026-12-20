/**
 * Límites de pedidos por IP. Compartidos entre /api (legado) y /api/v1.
 */
const rateLimit = require("express-rate-limit");

const make = (windowMs, max, message, code, extra = {}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message, code },
    ...extra,
  });

// General: una SPA hace varias peticiones por pantalla.
const generalLimiter = make(15 * 60 * 1000, 2000, "Demasiadas solicitudes, intentá más tarde", "RATE_LIMITED", {
  skip: (req) => req.method === "OPTIONS",
});

// Login: cuenta solo intentos fallidos (fuerza bruta).
const authLimiter = make(15 * 60 * 1000, 30, "Demasiados intentos fallidos de login, intentá más tarde", "AUTH_RATE_LIMITED", {
  skipSuccessfulRequests: true,
});

// Endpoints que envían emails: siempre responden 200, necesitan un límite estricto.
const emailLimiter = make(15 * 60 * 1000, 5, "Demasiados pedidos. Intentá de nuevo en unos minutos.", "RATE_LIMITED");

const paymentLimiter = make(60 * 1000, 60, "Demasiadas solicitudes de pago", "PAYMENT_RATE_LIMITED");

// Sugerencias de direcciones: el buscador consulta servicios públicos de OpenStreetMap.
const geoLimiter = make(60 * 1000, 60, "Demasiadas búsquedas de direcciones, esperá un momento", "RATE_LIMITED");

// Registro de teléfonos para push: se hace al iniciar sesión, pocas veces por usuario.
const pushLimiter = make(15 * 60 * 1000, 30, "Demasiados registros de dispositivo, intentá más tarde", "RATE_LIMITED");

// Cron de recordatorios: corre una vez por hora; el margen cubre reintentos.
const cronLimiter = make(60 * 60 * 1000, 20, "Demasiadas ejecuciones", "RATE_LIMITED");

module.exports = { generalLimiter, authLimiter, emailLimiter, paymentLimiter, geoLimiter, pushLimiter, cronLimiter };
