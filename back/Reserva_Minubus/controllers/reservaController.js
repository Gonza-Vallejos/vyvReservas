const reservaService = require("../services/reservaService");
const { sendSuccess, sendError, sendList } = require("../utils/responseHandler");
const { parsePagination } = require("../utils/pagination");
const appLogger = require("../utils/logger");
const { isAdmin, isCliente } = require("../middlewares/accessControl");

/**
 * GET /api/v1/reservas — colección filtrada según quién pregunta:
 * admin → todas (o las de ?empresaId=); empresa/mostrador → las de su empresa; cliente → las propias.
 */
exports.listarReservas = async (req, res) => {
  try {
    const pagination = parsePagination(req);
    let reservas;
    if (isAdmin(req.usuario)) reservas = await reservaService.getAll(pagination, { empresaId: req.query.empresaId || null });
    else if (isCliente(req.usuario)) reservas = await reservaService.getByUsuario(req.usuario.id, pagination);
    else reservas = await reservaService.getReservasByEmpresa(req.usuario.id_empresa, pagination);
    sendList(res, reservas, pagination);
  } catch (error) {
    sendError(res, "Error al obtener las reservas", 500, error);
  }
};

exports.obtenerReservaPorId = async (req, res) => {
  try {
    const reserva = await reservaService.getById(req.params.id);
    if (!reserva) return sendError(res, "Reserva no encontrada", 404);
    sendSuccess(res, reserva);
  } catch (error) {
    sendError(res, "Error al obtener la reserva", 500, error);
  }
};

/** GET /api/v1/reservas/:id/comprobante — comprobante de una reserva pagada (online o en mostrador). */
exports.obtenerComprobante = async (req, res) => {
  try {
    const comprobante = await reservaService.getComprobante(req.params.id);
    if (!comprobante) return sendError(res, "La reserva todavía no está pagada", 404, { code: "RESERVA_NO_PAGADA" });
    sendSuccess(res, comprobante);
  } catch (error) {
    sendError(res, "Error al obtener el comprobante", 500, error);
  }
};

exports.crearReserva = async (req, res) => {
  appLogger.info("reservation_create_started", {
    requestId: req.requestId,
    userId: req.usuario?.id,
    perfil: req.usuario?.perfil,
    bodyUserId: req.body?.usuarios_id,
    viajeId: req.body?.viajes_id,
    pasajeros: req.body?.pasajeros?.length || req.body?.personas?.length,
  });
  try {
    const { pasajeros, ...reservaData } = req.body;
    const listaPasajeros = pasajeros || reservaData.personas || [];
    const nuevaReserva = await reservaService.create(reservaData, listaPasajeros);
    sendSuccess(res, nuevaReserva, "Reserva creada correctamente", 201);
  } catch (error) {
    appLogger.error("reservation_create_failed", {
      requestId: req.requestId,
      userId: req.usuario?.id,
      viajeId: req.body?.viajes_id,
      ...appLogger.errorDetails(error),
    });
    if (error.code === "SEAT_ALREADY_TAKEN" || error.name === "SeatAlreadyTakenError" || error.status === 409) {
      return sendError(res, error.message, 409, {
        code: "SEAT_ALREADY_TAKEN",
        asientosEnConflicto: error.asientosEnConflicto || []
      });
    }
    if (error.message === "NO_AVAILABILITY" || error.code === "NO_AVAILABILITY") {
      return sendError(res, "No hay lugares disponibles para este viaje", 400);
    }
    sendError(res, error.message || "Error al crear la reserva", error.status || 500, error);
  }
};

exports.actualizarReserva = async (req, res) => {
  try {
    // El :id de esta ruta es el de un PASAJERO (así lo usa la app y el validador).
    const actualizado = await reservaService.updatePasajero(req.params.id, req.body);
    if (!actualizado) return sendError(res, "Pasajero no encontrado", 404);
    sendSuccess(res, null, "Pasajero actualizado");
  } catch (error) {
    if (error.code === "PASAJERO_YA_EN_VIAJE") return sendError(res, error.message, error.status, error);
    sendError(res, "Error al actualizar la reserva", 500, error);
  }
};

exports.eliminarReserva = async (req, res) => {
  try {
    const eliminado = await reservaService.delete(req.params.id);
    if (!eliminado) return sendError(res, "Reserva no encontrada", 404);
    sendSuccess(res, null, "Reserva eliminada");
  } catch (error) {
    sendError(res, "Error al eliminar la reserva", 500, error);
  }
};

exports.eliminarPasajero = async (req, res) => {
  try {
    const eliminado = await reservaService.deletePasajero(req.params.id);
    if (!eliminado) return sendError(res, "Pasajero no encontrado", 404);
    sendSuccess(res, null, "Pasajero eliminado de la reserva");
  } catch (error) {
    sendError(res, "Error al eliminar el pasajero", 500, error);
  }
};

exports.listarPasajerosPorReserva = async (req, res) => {
  try {
    const pasajeros = await reservaService.getPasajerosByReserva(req.params.id);
    sendSuccess(res, pasajeros);
  } catch (error) {
    sendError(res, "Error al obtener pasajeros de la reserva", 500, error);
  }
};

exports.listarPasajeroPorId = async (req, res) => {
  try {
    const { Pasajeros: ModelPasajeros } = require("../models");
    const pasajero = await ModelPasajeros.findByPk(req.params.id);
    if (!pasajero) return sendError(res, "Pasajero no encontrado", 404);
    sendSuccess(res, pasajero);
  } catch (error) {
    sendError(res, "Error al obtener pasajero", 500, error);
  }
};

exports.listarPasajerosPorViaje = async (req, res) => {
  try {
    const pasajeros = await reservaService.getPasajerosByViaje(req.params.id);
    sendSuccess(res, pasajeros);
  } catch (error) {
    sendError(res, "Error al obtener pasajeros del viaje", 500, error);
  }
};

exports.obtenerReservasPorEmpresa = async (req, res) => {
  try {
    const pagination = parsePagination(req);
    const reservas = await reservaService.getReservasByEmpresa(req.params.id, pagination);
    sendList(res, reservas, pagination);
  } catch (error) {
    sendError(res, "Error al obtener reservas por empresa", 500, error);
  }
};

exports.listarReservasPorViaje = async (req, res) => {
  try {
    sendSuccess(res, await reservaService.getReservasByViaje(req.params.id));
  } catch (error) {
    sendError(res, "Error al obtener reservas del viaje", 500, error);
  }
};

