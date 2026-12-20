/**
 * Autenticación de tareas programadas (cron): header `Authorization: Bearer <CRON_SECRET>`.
 *
 * - Sin CRON_SECRET configurado (o con menos de 32 caracteres) la ruta no existe (404).
 * - La comparación es de tiempo constante (no revela cuántos caracteres coinciden).
 */
const crypto = require("crypto");
const { sendError } = require("../utils/responseHandler");
const appLogger = require("../utils/logger");

const hash = (valor) => crypto.createHash("sha256").update(String(valor)).digest();

const requireCronSecret = (req, res, next) => {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || secreto.length < 32) return sendError(res, "Recurso no encontrado", 404);

  const enviado = req.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] || "";
  if (!crypto.timingSafeEqual(hash(enviado), hash(secreto))) {
    appLogger.warn("cron_secret_invalido", { requestId: req.requestId, path: req.originalUrl });
    return sendError(res, "No autorizado", 401);
  }
  next();
};

module.exports = { requireCronSecret };
