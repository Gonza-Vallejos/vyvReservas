const cuentaService = require('../services/cuentaService');
const authService = require("../services/authService");
const { sendSuccess, sendError } = require("../utils/responseHandler");
const appLogger = require("../utils/logger");
const { setSessionCookie, clearSessionCookie } = require('../utils/sessionCookie');
const { randomBytes } = require('crypto');

const APP_WEB_URL = (process.env.APP_WEB_URL || 'https://vyvreservas.expo.app').replace(/\/+$/, '');

/**
 * Página mínima que intenta abrir la app móvil y, si no, redirige a la web.
 * El script inline se habilita con un nonce por respuesta (la CSP global lo bloquea)
 * y los valores se serializan con JSON.stringify para que no puedan romper el script.
 */
const sendRedirectPage = (res, { deepLink, fallbackPath }) => {
  const nonce = randomBytes(16).toString('base64');
  const fallbackWeb = `${APP_WEB_URL}${fallbackPath}`;
  const js = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
  );
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  return res.type('html').send(`<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <title>Redirigiendo…</title>
    <script nonce="${nonce}">
      var deepLink = ${js(deepLink)};
      var fallbackWeb = ${js(fallbackWeb)};
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
        window.location.href = deepLink;
        setTimeout(function () { window.location.href = fallbackWeb; }, 2000);
      } else {
        window.location.href = fallbackWeb;
      }
    </script>
  </head>
  <body><p>Redirigiendo…</p></body>
</html>`);
};

exports.login = async (req, res) => {
  const { usuario, contrasenia } = req.body;
  try {
    const data = await authService.login(usuario, contrasenia);
    appLogger.info("login_succeeded", {
      requestId: req.requestId,
      userId: data?.usuario?.id,
      perfil: data?.usuario?.perfil_id,
    });
    if (req.get('X-Session-Auth') === 'cookie') {
      setSessionCookie(res, data.token);
    }
    sendSuccess(res, data);
  } catch (error) {
    appLogger.warn("login_failed", {
      requestId: req.requestId,
      usuario,
      reason: error.message,
    });
    if (error.message === "USER_NOT_FOUND" || error.message === "INVALID_PASSWORD") {
      return sendError(res, "Credenciales inválidas", 401);
    }
    if (error.message === "EMAIL_NOT_VERIFIED") {
      return res.status(403).json({
        success: false,
        message: "Tenés que verificar tu email antes de iniciar sesión. Revisá tu correo o pedí un nuevo enlace.",
        code: "EMAIL_NOT_VERIFIED",
      });
    }
    sendError(res, "Error en el servidor", 500, error);
  }
};

exports.currentSession = (req, res) => {
  const { id, nombre, apellido, dni, telefono, email, usuario, perfil, perfil_id, empresa_id } = req.usuario;
  return sendSuccess(res, {
    usuario: {
      id,
      nombre,
      apellido,
      dni,
      telefono,
      email,
      usuario,
      perfil,
      perfil_id,
      id_empresa: empresa_id ?? req.usuario.id_empresa ?? null,
    },
  });
};

exports.logout = (req, res) => {
  clearSessionCookie(res);
  return sendSuccess(res, null, 'Sesión cerrada');
};

exports.verificarEmail = async (req, res) => {
  try {
    const { token } = req.params;
    await authService.verifyToken(token);
    return sendRedirectPage(res, { deepLink: 'minibus://login', fallbackPath: '/login' });
  } catch (error) {
    sendError(res, "Token inválido o expirado", 400);
  }
};

exports.reenviarVerificacion = async (req, res) => {
  try {
    await authService.resendVerification(req.body.email);
  } catch (error) {
    appLogger.error("resend_verification_failed", { requestId: req.requestId, ...appLogger.errorDetails(error) });
  }
  // Misma respuesta siempre: no revela si el email existe.
  sendSuccess(res, null, "Si la cuenta existe y no está verificada, te enviamos un nuevo enlace.");
};

exports.solicitarRecuperacion = async (req, res) => {
  try {
    await authService.requestPasswordReset(req.body.email);
  } catch (error) {
    appLogger.error("password_reset_request_failed", { requestId: req.requestId, ...appLogger.errorDetails(error) });
  }
  // Misma respuesta siempre: no revela si el email existe.
  sendSuccess(res, null, "Si el correo está registrado, recibirás un enlace.");
};

exports.resetearContrasenia = async (req, res) => {
  try {
    await authService.resetPassword(req.params.token, req.body.nuevaContrasenia);
    sendSuccess(res, null, "Contraseña actualizada correctamente");
  } catch (error) {
    sendError(res, "Token inválido o expirado", 400);
  }
};

exports.abrirApp = (req, res) => {
  const { token } = req.params;
  // El token de recuperación es hex de 64 caracteres; cualquier otra cosa se rechaza
  // (evita inyectar contenido en la página).
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return sendError(res, "Token inválido o expirado", 400);
  }
  return sendRedirectPage(res, {
    deepLink: `minibus://resetear/${token}`,
    fallbackPath: `/resetear/${token}`,
  });
};

/**
 * DELETE /api/v1/auth/cuenta — el usuario elimina su propia cuenta (pide la contraseña).
 * Anonimiza sus datos, cierra la sesión y la invalida.
 */
exports.eliminarCuenta = async (req, res) => {
  try {
    await cuentaService.eliminarCuentaPropia(req.usuario.id, req.body.contrasenia);
    clearSessionCookie(res);
    return sendSuccess(res, null, 'Tu cuenta fue eliminada');
  } catch (error) {
    if (error.status && error.status < 500) return sendError(res, error.message, error.status, error);
    return sendError(res, 'No se pudo eliminar la cuenta', 500, error);
  }
};
