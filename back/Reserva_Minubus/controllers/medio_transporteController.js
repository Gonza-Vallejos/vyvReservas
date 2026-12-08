const transporteService = require("../services/medioTransporteService");
const { sendSuccess, sendError, sendList } = require("../utils/responseHandler");
const { parsePagination } = require("../utils/pagination");
const { isAdmin } = require("../middlewares/accessControl");

exports.obtenerTransportes = async (req, res) => {
  try {
    const pagination = parsePagination(req);
    const transportes = isAdmin(req.usuario)
      ? await transporteService.getAll(pagination)
      : await transporteService.getByEmpresa(req.usuario.id_empresa, pagination);
    sendList(res, transportes, pagination);
  } catch (error) {
    sendError(res, "Error al obtener los transportes", 500, error);
  }
};

exports.obtenerTransportesPorEmpresa = async (req, res) => {
  try {
    const pagination = parsePagination(req);
    const transportes = await transporteService.getByEmpresa(req.params.id, pagination);
    sendList(res, transportes, pagination);
  } catch (error) {
    sendError(res, "Error al obtener transportes por empresa", 500, error);
  }
};

exports.obtenerTransportePorId = async (req, res) => {
  try {
    const transporte = await transporteService.getById(req.params.id);
    if (!transporte) return sendError(res, "Transporte no encontrado", 404);
    sendSuccess(res, transporte);
  } catch (error) {
    sendError(res, "Error al obtener el transporte", 500, error);
  }
};

exports.crearTransporte = async (req, res) => {
  try {
    // Fuera del admin, el transporte siempre se crea en la empresa del usuario.
    const data = isAdmin(req.usuario)
      ? req.body
      : { ...req.body, empresa_id: req.usuario.id_empresa };
    if (!data.empresa_id) return sendError(res, "La empresa es obligatoria", 400);
    const nuevo = await transporteService.create(data);
    sendSuccess(res, nuevo, "Transporte creado", 201);
  } catch (error) {
    sendError(res, "Error al crear el transporte", 500, error);
  }
};

exports.actualizarTransporte = async (req, res) => {
  try {
    const actualizado = await transporteService.update(req.params.id, req.body);
    if (!actualizado) return sendError(res, "Transporte no encontrado o sin cambios", 404);
    sendSuccess(res, null, "Transporte actualizado y viajes futuros modificados correctamente");
  } catch (error) {
    if (error.message === "CAPACITY_BELOW_OCCUPIED") {
      return sendError(
        res,
        `No se puede reducir la capacidad: el viaje #${error.details.viajeId} ya tiene ${error.details.ocupados} pasajeros (asiento más alto: ${error.details.asientoMax}).`,
        409
      );
    }
    sendError(res, "Error al actualizar el transporte", 500, error);
  }
};

exports.eliminarTransporte = async (req, res) => {
  try {
    await transporteService.delete(req.params.id);
    sendSuccess(res, null, "Transporte eliminado correctamente");
  } catch (error) {
    if (error.message === "CANNOT_DELETE_WITH_TRIPS") {
      return sendError(res, "No se puede eliminar el transporte porque tiene viajes asignados.", 400);
    }
    sendError(res, "Error al eliminar el transporte", 500, error);
  }
};

exports.obtenerViajesPorTransporte = async (req, res) => {
  try {
    const viajes = await transporteService.getTrips(req.params.id);
    sendSuccess(res, viajes, viajes.length === 0 ? "No hay viajes asignados" : "Viajes obtenidos");
  } catch (error) {
    sendError(res, "Error al obtener viajes del transporte", 500, error);
  }
};

exports.verificarTransporteSinReservas = async (req, res) => {
  try {
    const sinReservas = await transporteService.checkNoReservations(req.params.id);
    sendSuccess(res, { sinReservas }, sinReservas ? "Sin reservas futuras" : "Tiene reservas futuras");
  } catch (error) {
    sendError(res, "Error al verificar reservas", 500, error);
  }
};
