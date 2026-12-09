const geoService = require("../services/geoService");
const { sendSuccess, sendError } = require("../utils/responseHandler");

const fallaDeMapas = (res, error) =>
  error.code === "GEO_SERVICIO_NO_DISPONIBLE"
    ? sendError(res, "El servicio de mapas no está disponible en este momento. Escribí la dirección a mano.", 503, error)
    : sendError(res, "Error al consultar el mapa", 500, error);

/** GET /api/v1/geo/buscar?q=&cerca= — sugerencias de direcciones. */
exports.buscar = async (req, res) => {
  try {
    const sugerencias = await geoService.buscar(req.query.q, { cerca: req.query.cerca });
    sendSuccess(res, sugerencias);
  } catch (error) {
    fallaDeMapas(res, error);
  }
};

/** GET /api/v1/geo/reverse?lat=&lng= — dirección de un punto del mapa. */
exports.reverse = async (req, res) => {
  try {
    sendSuccess(res, await geoService.direccionDePunto(req.query.lat, req.query.lng));
  } catch (error) {
    fallaDeMapas(res, error);
  }
};

/** GET /api/v1/geo/localidad?nombre= — centro de una localidad, para abrir el mapa ahí. */
exports.localidad = async (req, res) => {
  try {
    const centro = await geoService.centroDeLocalidad(req.query.nombre);
    if (!centro) return sendError(res, "Localidad no encontrada en el mapa", 404);
    sendSuccess(res, centro);
  } catch (error) {
    fallaDeMapas(res, error);
  }
};
