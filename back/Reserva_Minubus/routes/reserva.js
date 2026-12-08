const express = require('express');
const router = express.Router();
const { validateIdParams } = require('../middlewares/validate');
const reservaController = require('../controllers/reservaController');
const validateReserva = require('../middlewares/validateReserva');
const validatePasajero = require('../middlewares/validatePasajero');
const validateUpdatePasajero = require('../middlewares/validarUpdatePasajero');
const { autenticarToken, permitirPerfiles, PROFILES } = require('../middlewares/authMiddleware');
const {
  requireReservaAccess,
  requirePasajeroAccess,
  requireViajeAccess,
  requireSameEmpresa,
  isCliente,
  isAdmin,
} = require('../middlewares/accessControl');

/**
 * Un cliente solo puede reservar a su nombre: se ignora usuarios_id del body.
 * Personal de empresa solo puede reservar en viajes de su empresa.
 */
const prepararReserva = (req, res, next) => {
  if (isCliente(req.usuario)) {
    req.body.usuarios_id = req.usuario.id;
  }
  if (isAdmin(req.usuario) || isCliente(req.usuario)) return next();
  return requireViajeAccess((r) => r.body?.viajes_id)(req, res, next);
};

const V = require('../middlewares/validateRequests');
const ALL_RESERVA = [PROFILES.ADMINISTRADOR, PROFILES.CLIENTE, PROFILES.EMPRESA, PROFILES.MOSTRADOR];

/**
 * @swagger
 * tags:
 *   name: Reservas
 *   description: Gestión de reservas y pasajeros
 */

/**
 * @swagger
 * /api/reserva:
 *   get:
 *     summary: Obtener todas las reservas
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 */
router.get('/', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.EMPRESA, PROFILES.MOSTRADOR), reservaController.obtenerReservas);

/**
 * @swagger
 * /api/reserva/usuario:
 *   get:
 *     summary: Obtener reservas por usuario
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 */
router.get('/usuario', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.CLIENTE, PROFILES.EMPRESA, PROFILES.MOSTRADOR), reservaController.obtenerReservasPorUsuario);

/**
 * @swagger
 * /api/reserva/{id}:
 *   get:
 *     summary: Obtener una reserva por ID
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 */
router.get('/:id(\\d+)', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.CLIENTE, PROFILES.EMPRESA, PROFILES.MOSTRADOR), requireReservaAccess(), reservaController.obtenerReservaPorId);

/**
 * @swagger
 * /api/reserva:
 *   post:
 *     summary: Crear una nueva reserva con pasajeros
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [viajes_id, usuarios_id, pasajeros]
 *             properties:
 *               viajes_id:
 *                 type: integer
 *               usuarios_id:
 *                 type: integer
 *               idempotencyKey:
 *                 type: string
 *                 description: Clave única para evitar reservas duplicadas
 *               asientos_reservados:
 *                 type: integer
 *               pasajeros:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     nombre:
 *                       type: string
 *                     apellido:
 *                       type: string
 *                     dni:
 *                       type: integer
 */
router.post('/', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.CLIENTE, PROFILES.MOSTRADOR), V.normalizarPasajeros, prepararReserva, validateReserva, validatePasajero, reservaController.crearReserva);

/**
 * @swagger
 * /api/reserva/{id}:
 *   put:
 *     summary: Actualizar una reserva
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 */
router.put('/:id(\\d+)', autenticarToken, permitirPerfiles(PROFILES.EMPRESA, PROFILES.MOSTRADOR, PROFILES.CLIENTE), requirePasajeroAccess('id'), validateUpdatePasajero, reservaController.actualizarReserva);

/**
 * @swagger
 * /api/reserva/{id}:
 *   delete:
 *     summary: Eliminar una reserva (lógico)
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 */
router.delete('/:id(\\d+)', autenticarToken, permitirPerfiles(PROFILES.EMPRESA, PROFILES.MOSTRADOR, PROFILES.CLIENTE), requireReservaAccess(), reservaController.eliminarReserva);

/**
 * @swagger
 * /api/reserva/pasajero/{id}:
 *   delete:
 *     summary: Eliminar un pasajero de una reserva
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 */
router.delete('/pasajero/:id', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR, PROFILES.CLIENTE, PROFILES.CHOFER), requirePasajeroAccess('id'), reservaController.eliminarPasajero);

/**
 * @swagger
 * /api/reserva/{id}/pasajeros:
 *   get:
 *     summary: Listar pasajeros por reserva
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 */
router.get('/:id(\\d+)/pasajeros', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR, PROFILES.CLIENTE), requireReservaAccess(), reservaController.listarPasajerosPorReserva);

/**
 * @swagger
 * /api/reserva/pasajeros/all:
 *   get:
 *     summary: Listar todos los pasajeros (Admin)
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 */
router.get('/pasajeros/all', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR), reservaController.listarTodosLosPasajeros);

/**
 * @swagger
 * /api/reserva/viaje/{id}/pasajeros:
 *   get:
 *     summary: Listar pasajeros por viaje
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 */
router.get('/viaje/:id/pasajeros', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR, PROFILES.CHOFER, PROFILES.EMPRESA), requireViajeAccess(), reservaController.listarPasajerosPorViaje);

/**
 * @swagger
 * /api/reserva/empresa/{id}:
 *   get:
 *     summary: Obtener reservas por empresa
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 */
router.get('/empresa/:id', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR, PROFILES.EMPRESA), requireSameEmpresa('id'), reservaController.obtenerReservasPorEmpresa);

// Rutas de compatibilidad para endpoints de la app móvil
router.post('/crearReserva', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.CLIENTE), V.normalizarPasajeros, prepararReserva, validateReserva, validatePasajero, reservaController.crearReserva);
router.get('/obtenerReservasPorUsuario', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.CLIENTE, PROFILES.EMPRESA, PROFILES.MOSTRADOR), reservaController.obtenerReservasPorUsuario);
router.put('/actualizarReserva/:id', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.CLIENTE), requirePasajeroAccess('id'), validateUpdatePasajero, reservaController.actualizarReserva);
router.put('/eliminarReserva/:id', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR, PROFILES.CLIENTE), requireReservaAccess(), reservaController.eliminarReserva);
router.put('/eliminarPasajero/:id', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR, PROFILES.CLIENTE, PROFILES.CHOFER), requirePasajeroAccess('id'), reservaController.eliminarPasajero);
router.get('/listarPasajeroPorId/:id', autenticarToken, permitirPerfiles(...ALL_RESERVA), requireReservaAccess(), reservaController.obtenerReservaPorId);
router.get('/listarPasajerosPorReserva/:id', autenticarToken, permitirPerfiles(...ALL_RESERVA), requireReservaAccess(), reservaController.listarPasajerosPorReserva);
router.get('/listarPasajeroPorViaje/:id', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR, PROFILES.CHOFER, PROFILES.EMPRESA), requireViajeAccess(), reservaController.listarPasajerosPorViaje);
router.get('/listarReservasPorViaje/:id', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR, PROFILES.CHOFER, PROFILES.EMPRESA), requireViajeAccess(), reservaController.listarPasajerosPorViaje);
router.get('/listarReservasYPasajerosPorViaje/:id', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR, PROFILES.CHOFER, PROFILES.EMPRESA), requireViajeAccess(), reservaController.listarPasajerosPorViaje);
router.get('/obtenerReservasPorEmpresa/:id', autenticarToken, permitirPerfiles(PROFILES.ADMINISTRADOR, PROFILES.MOSTRADOR, PROFILES.EMPRESA), requireSameEmpresa('id'), reservaController.obtenerReservasPorEmpresa);

validateIdParams(router, ['id']);

module.exports = router;
