const viajesService = require("../services/viajesService");
const recorridoService = require("../services/recorridoService");
const { sendSuccess, sendError, sendList } = require("../utils/responseHandler");
const { parsePagination } = require("../utils/pagination");
const appLogger = require("../utils/logger");
const { isAdmin, sameEmpresa, empresaIdDeViaje } = require("../middlewares/accessControl");

exports.obtenerViajes = async (req, res) => {
  try {
    const pagination = parsePagination(req);
    const viajes = isAdmin(req.usuario)
      ? await viajesService.getAll(pagination, { empresaId: req.query.empresaId || null })
      : await viajesService.getByEmpresa(req.usuario.id_empresa, pagination);
    sendList(res, viajes, pagination);
  } catch (error) {
    sendError(res, "Error al obtener los viajes", 500, error);
  }
};

exports.obtenerViajePorId = async (req, res) => {
  try {
    const viaje = await viajesService.getById(req.params.id);
    if (!viaje) return sendError(res, "Viaje no encontrado", 404);
    sendSuccess(res, viaje);
  } catch (error) {
    sendError(res, "Error al obtener el viaje", 500, error);
  }
};

exports.obtenerViajesDisponibles = async (req, res) => {
  try {
    const { origen, destino, fecha } = req.query;
    const pagination = parsePagination(req);
    const viajes = await viajesService.getAvailable(origen, destino, fecha, pagination);
    sendList(res, viajes, pagination);
  } catch (error) {
    console.error('Error en búsqueda de viajes:', error);
    sendError(res, "Error al obtener viajes disponibles", 500, error);
  }
};

exports.crearViaje = async (req, res) => {
  appLogger.info("trip_create_started", {
    requestId: req.requestId,
    userId: req.usuario?.id,
    perfil: req.usuario?.perfil,
    origen: req.body?.origenLocalidad,
    destino: req.body?.destinoLocalidad,
    usuarioEmpresaId: req.body?.usuarioEmpresa_id,
    medioTransporteId: req.body?.medioTransporte_id,
  });
  try {
    const nuevo = await viajesService.create(req.body);
    appLogger.info("trip_create_succeeded", {
      requestId: req.requestId,
      userId: req.usuario?.id,
      viajeId: nuevo.id,
    });
    sendSuccess(res, nuevo, "Viaje creado exitosamente", 201);
  } catch (error) {
    appLogger.error("trip_create_failed", {
      requestId: req.requestId,
      userId: req.usuario?.id,
      ...appLogger.errorDetails(error),
    });
    const messages = {
      "INVALID_TRANSPORTE": "El medio de transporte no es válido",
      "INVALID_CHOFER": "El usuario no es válido o no tiene perfil de chofer",
      "EMPRESA_MISMATCH": "El usuario no pertenece a la misma empresa que el medio de transporte"
    };
    sendError(res, messages[error.message] || "Error al crear el viaje", 400, error);
  }
};

exports.actualizarViajes = async (req, res) => {
  try {
    const actualizado = await viajesService.update(req.params.id, req.body);
    if (!actualizado) return sendError(res, "Viaje no encontrado", 404);
    sendSuccess(res, null, "Viaje actualizado");
  } catch (error) {
    appLogger.error("trip_update_failed", {
      requestId: req.requestId,
      userId: req.usuario?.id,
      viajeId: req.params.id,
      ...appLogger.errorDetails(error),
    });
    const messages = {
      "INVALID_TRANSPORTE": "El medio de transporte no es válido",
      "INVALID_CHOFER": "El usuario seleccionado no tiene perfil de chofer",
      "EMPRESA_MISMATCH": "El chofer y el medio de transporte deben pertenecer a la misma empresa"
    };
    sendError(res, messages[error.message] || "Error al actualizar el viaje", 400, error);
  }
};

exports.eliminarViajes = async (req, res) => {
  try {
    await viajesService.delete(req.params.id);
    sendSuccess(res, null, "Viaje eliminado");
  } catch (error) {
    const messages = {
      "TRIP_ALREADY_HAPPENED": "No se puede eliminar un viaje que ya ocurrió",
      "HAS_RESERVATIONS": "No se puede eliminar el viaje porque tiene reservas asignadas."
    };
    sendError(res, messages[error.message] || "Error al eliminar el viaje", 400, error);
  }
};

exports.obtenerViajesPorEmpresa = async (req, res) => {
  try {
    const pagination = parsePagination(req);
    const viajes = await viajesService.getByEmpresa(req.params.id, pagination);
    sendList(res, viajes, pagination);
  } catch (error) {
    sendError(res, "Error al obtener viajes de la empresa", 500, error);
  }
};

exports.obtenerViajesPorChofer = async (req, res) => {
  try {
    const viajes = await viajesService.getByChofer(req.params.id);
    sendSuccess(res, viajes);
  } catch (error) {
    sendError(res, "Error al obtener viajes del chofer", 500, error);
  }
};

exports.obtenerAsientosOcupados = async (req, res) => {
  try {
    // Los datos de los pasajeros solo se muestran al admin o al personal de la empresa del viaje.
    let esStaff = isAdmin(req.usuario);
    if (!esStaff) {
      const { empresaId } = await empresaIdDeViaje(req.params.id);
      esStaff = sameEmpresa(req.usuario, empresaId);
    }
    const asientos = await viajesService.getAsientosOcupados(req.params.id, esStaff);
    if (!asientos) return sendError(res, "Viaje no encontrado", 404);
    sendSuccess(res, asientos);
  } catch (error) {
    sendError(res, "Error al obtener asientos ocupados", 500, error);
  }
};

/** GET /api/v1/viajes/:id/recorrido — orden de subidas y bajadas con el trazado. */
exports.obtenerRecorrido = async (req, res) => {
  try {
    sendSuccess(res, await recorridoService.getRecorrido(req.params.id));
  } catch (error) {
    if (error.statusCode === 404 || error.status === 404) return sendError(res, "Viaje no encontrado", 404);
    sendError(res, "Error al calcular el recorrido", 500, error);
  }
};
