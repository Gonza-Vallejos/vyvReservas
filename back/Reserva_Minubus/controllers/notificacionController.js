const notificacionService = require("../services/notificacionService");
const { sendSuccess, sendList, sendError } = require("../utils/responseHandler");
const { parsePagination } = require("../utils/pagination");

// Siempre se usa el usuario de la sesión (req.usuario.id), nunca un id que mande el cliente.

/** GET /api/v1/notificaciones — avisos propios, los más nuevos primero. */
exports.listar = async (req, res) => {
  try {
    const pagination = parsePagination(req);
    sendList(res, await notificacionService.listar(req.usuario.id, pagination), pagination);
  } catch (error) {
    sendError(res, "Error al obtener las notificaciones", 500, error);
  }
};

/** GET /api/v1/notificaciones/no-leidas — cantidad para el globito de la campanita. */
exports.contarNoLeidas = async (req, res) => {
  try {
    sendSuccess(res, { cantidad: await notificacionService.contarNoLeidas(req.usuario.id) });
  } catch (error) {
    sendError(res, "Error al contar las notificaciones", 500, error);
  }
};

/** PATCH /api/v1/notificaciones/:id — { leida: true|false } */
exports.marcarLeida = async (req, res) => {
  try {
    const ok = await notificacionService.marcarLeida(req.usuario.id, req.params.id, req.body.leida);
    if (!ok) return sendError(res, "Notificación no encontrada", 404);
    sendSuccess(res, { id: Number(req.params.id), leida: req.body.leida });
  } catch (error) {
    sendError(res, "Error al actualizar la notificación", 500, error);
  }
};

/** PATCH /api/v1/notificaciones — { leida: true } marca todas. */
exports.marcarTodas = async (req, res) => {
  try {
    const actualizadas = await notificacionService.marcarTodas(req.usuario.id, req.body.leida);
    sendSuccess(res, { actualizadas });
  } catch (error) {
    sendError(res, "Error al actualizar las notificaciones", 500, error);
  }
};

/** POST /api/v1/notificaciones/dispositivos — teléfono { token, plataforma } o navegador { plataforma: "web", suscripcion }. */
exports.registrarDispositivo = async (req, res) => {
  try {
    const { token, plataforma, suscripcion } = req.body;
    if (plataforma === "web" && !notificacionService.clavePublicaWeb()) {
      return sendError(res, "Las notificaciones en la web todavía no están disponibles", 503);
    }
    await notificacionService.registrarDispositivo(req.usuario.id, { token, plataforma, suscripcion });
    sendSuccess(res, { registrado: true }, "Dispositivo registrado", 201);
  } catch (error) {
    sendError(res, "Error al registrar el dispositivo", 500, error);
  }
};

/** GET /api/v1/notificaciones/clave-web — clave pública VAPID para suscribir el navegador. */
exports.claveWeb = async (req, res) => {
  const clavePublica = notificacionService.clavePublicaWeb();
  if (!clavePublica) return sendError(res, "Las notificaciones en la web todavía no están disponibles", 503);
  sendSuccess(res, { clavePublica });
};

/** DELETE /api/v1/notificaciones/dispositivos — { token } (en la web, el endpoint). Se llama al cerrar sesión. */
exports.quitarDispositivo = async (req, res) => {
  try {
    await notificacionService.quitarDispositivo(req.usuario.id, req.body.token);
    sendSuccess(res, { quitado: true }, "Dispositivo quitado");
  } catch (error) {
    sendError(res, "Error al quitar el dispositivo", 500, error);
  }
};
