const express = require("express");
const router = express.Router();
const ventasController = require("../controllers/ventasController");
const { autenticarToken, permitirPerfiles, PROFILES } = require("../middlewares/authMiddleware");
const { requireReservaAccess } = require("../middlewares/accessControl");

/**
 * @swagger
 * tags:
 *   name: DetalleVenta
 *   description: Gestión de detalles de facturación
 */

/**
 * @swagger
 * /api/detalle-venta:
 *   post:
 *     summary: Crear detalle de venta (Manual)
 *     tags: [DetalleVenta]
 */
router.post(
  "/",
  autenticarToken,
  permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR),
  requireReservaAccess((req) => req.body?.reserva_id),
  ventasController.crearVenta // Reusing the main create method which handles details
);

module.exports = router;
