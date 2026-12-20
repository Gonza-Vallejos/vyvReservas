const ventasService = require("../services/ventasService");
const { sendSuccess, sendError, sendList } = require("../utils/responseHandler");
const { parsePagination } = require("../utils/pagination");

exports.obtenerVentas = async (req, res) => {
  try {
    const pagination = parsePagination(req);
    const ventas = await ventasService.getAll(pagination);
    sendList(res, ventas, pagination);
  } catch (error) {
    sendError(res, "Error al obtener las ventas", 500, error);
  }
};

exports.obtenerVentasPorId = async (req, res) => {
  try {
    const venta = await ventasService.getById(req.params.id);
    if (!venta) return sendError(res, "Venta no encontrada", 404);
    sendSuccess(res, venta);
  } catch (error) {
    sendError(res, "Error al obtener la venta", 500, error);
  }
};

exports.crearVenta = async (req, res) => {
  try {
    const { reserva_id, formaPago, descuento } = req.body;
    // Quién cobra sale del token, nunca del cuerpo de la petición.
    const nuevaVenta = await ventasService.create({ reserva_id, formaPago, descuento, usuario_id: req.usuario.id });
    sendSuccess(res, nuevaVenta, "Venta registrada", 201);
  } catch (error) {
    sendError(res, error.status ? error.message : "Error al crear la venta", error.status || 500, error);
  }
};

exports.obtenerVentaDetalleGeneral = async (req, res) => {
  try {
    const venta = await ventasService.getVentaDetalleGeneral(req.params.id);
    if (!venta) return sendError(res, "Información no encontrada", 404);
    sendSuccess(res, venta);
  } catch (error) {
    sendError(res, "Error al obtener detalle general", 500, error);
  }
};

