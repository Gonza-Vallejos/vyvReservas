/**
 * API v1 — diseño REST.
 *
 * Convenciones:
 *  - Recursos en plural y sustantivos (nunca verbos en la URL).
 *  - Sub-recursos para relaciones: /empresas/:id/viajes, /reservas/:id/pasajeros.
 *  - GET lee, POST crea (201), PUT reemplaza, PATCH actualiza parcialmente, DELETE borra.
 *  - Listados paginados: ?page=1&limit=20 → { data: [...], meta: { page, limit, total, totalPages } }.
 *  - Las colecciones se filtran según quién pregunta (admin: todo; empresa/mostrador/chofer:
 *    su empresa; cliente: lo propio).
 *  - Errores: { success: false, message, code, errors? }.
 *
 * La especificación completa está en config/openapi.v1.js (Swagger en /api-docs).
 */
const express = require("express");

const authController = require("../../controllers/authController");
const usuarioController = require("../../controllers/usuarioController");
const empresaController = require("../../controllers/empresaController");
const usuarioEmpresaController = require("../../controllers/usuarioEmpresaController");
const transporteController = require("../../controllers/medio_transporteController");
const viajesController = require("../../controllers/viajesController");
const reservaController = require("../../controllers/reservaController");
const pagoController = require("../../controllers/pagoController");
const ventasController = require("../../controllers/ventasController");
const reportesController = require("../../controllers/reportesController");
const ubicacionController = require("../../controllers/ubicacionController");
const geoController = require("../../controllers/geoController");
const notificacionController = require("../../controllers/notificacionController");

const { autenticarToken, permitirPerfiles, PROFILES } = require("../../middlewares/authMiddleware");
const AC = require("../../middlewares/accessControl");
const V = require("../../middlewares/validateRequests");
const { validateIdParams } = require("../../middlewares/validate");
const { authLimiter, emailLimiter, paymentLimiter, geoLimiter, pushLimiter } = require("../../middlewares/rateLimiters");

const validateUsuario = require("../../middlewares/validateUsuario");
const validateUpdateUsuario = require("../../middlewares/validateUpdateUsuario");
const validateUpdateContrasenia = require("../../middlewares/validateUdateContrasenia");
const validateResetContrasenia = require("../../middlewares/validateResetContrasenia");
const validateEmpleado = require("../../middlewares/validateEmpleado");
const validateEmpresa = require("../../middlewares/validateEmpresa");
const validateUpdateEmpresa = require("../../middlewares/validateUpdateEmpresa");
const validateAsignarDueno = require("../../middlewares/validateAsignarDueno");
const validateMedioTransporte = require("../../middlewares/validateMedio_Transporte");
const validateUpdateTransporte = require("../../middlewares/validateUpdateMedio_Transporte");
const validateViaje = require("../../middlewares/validateViajes");
const validateUpdateViaje = require("../../middlewares/validateUpdateViajes");
const validateReserva = require("../../middlewares/validateReserva");
const validatePasajero = require("../../middlewares/validatePasajero");
const validateUpdatePasajero = require("../../middlewares/validarUpdatePasajero");

const { ADMINISTRADOR: ADMIN, CLIENTE, MOSTRADOR, CHOFER, EMPRESA } = PROFILES;
const auth = autenticarToken;
const roles = (...p) => permitirPerfiles(...p);
const STAFF = [EMPRESA, MOSTRADOR, CHOFER];
const TODOS = [ADMIN, CLIENTE, ...STAFF];

/** Copia un parámetro de ruta al body, para reutilizar controladores existentes. */
const paramToBody = (param, field) => (req, res, next) => {
  req.body = { ...(req.body || {}), [field]: Number(req.params[param]) };
  next();
};

/**
 * Acepta también camelCase en el body (la API responde en camelCase):
 * `viajesId` → `viajes_id`, `comisionPorcentaje` → `comision_porcentaje`.
 * Si viene la versión snake_case, tiene prioridad.
 */
const CAMEL_EXCEPTIONS = { comisionPorcentaje: "comision_porcentaje" };
const camelInput = (req, res, next) => {
  const body = req.body;
  if (body && typeof body === "object" && !Array.isArray(body)) {
    for (const key of Object.keys(body)) {
      const snake = CAMEL_EXCEPTIONS[key] || (/[a-z]Id$/.test(key) ? `${key.slice(0, -2)}_id` : null);
      if (snake && body[snake] === undefined) body[snake] = body[key];
    }
  }
  next();
};

/** Clientes reservan a su nombre; el personal solo en viajes de su empresa. */
const prepararReserva = (req, res, next) => {
  if (AC.isCliente(req.usuario)) req.body.usuarios_id = req.usuario.id;
  if (AC.isAdmin(req.usuario) || AC.isCliente(req.usuario)) return next();
  return AC.requireViajeAccess((r) => r.body?.viajes_id)(req, res, next);
};

/** Para crear/editar viajes, el transporte también debe ser de la empresa del usuario. */
const transporteDelBody = (req, res, next) => {
  if (AC.isAdmin(req.usuario) || req.body?.medioTransporte_id == null) return next();
  return AC.requireTransporteAccess((r) => r.body.medioTransporte_id)(req, res, next);
};

const router = express.Router();
router.use(camelInput);

/* ============================== AUTH ============================== */
const authR = express.Router();
authR.post("/login", authLimiter, V.login, authController.login);
authR.post("/logout", authController.logout);
authR.get("/me", auth, authController.currentSession);
// Eliminar la cuenta propia (anonimiza los datos). Límite de intentos por la contraseña.
authR.delete("/cuenta", auth, authLimiter, V.eliminarCuenta, authController.eliminarCuenta);
authR.get("/verificar/:token", V.tokenVerificacion, authController.verificarEmail);
authR.post("/recuperar-contrasenia", emailLimiter, V.recuperarContrasenia, authController.solicitarRecuperacion);
authR.post("/resetear-contrasenia/:token", authLimiter, validateResetContrasenia, authController.resetearContrasenia);
authR.post("/reenviar-verificacion", emailLimiter, V.recuperarContrasenia, authController.reenviarVerificacion);
authR.get("/abrir-app/:token", authController.abrirApp);
router.use("/auth", authR);

/* ============================ USUARIOS ============================ */
const usuarios = express.Router();
usuarios.get("/", auth, roles(ADMIN), V.filtroEmpresa, usuarioController.obtenerUsuarios);
usuarios.post("/", validateUsuario, usuarioController.crearUsuario);
usuarios.get("/:id", auth, roles(...TODOS), AC.requireUsuarioAccess({ staffProfiles: [EMPRESA, MOSTRADOR] }), usuarioController.obtenerUsuarioPorId);
const updateUsuario = [auth, roles(...TODOS), AC.requireUsuarioAccess({ staffProfiles: [EMPRESA] }), validateUpdateUsuario, usuarioController.actualizarUsuario];
usuarios.patch("/:id", ...updateUsuario);
usuarios.put("/:id", ...updateUsuario);
usuarios.delete("/:id", auth, roles(ADMIN, EMPRESA), AC.requireUsuarioAccess({ allowSelf: false, staffProfiles: [EMPRESA] }), usuarioController.eliminarUsuario);
usuarios.put("/:id/perfil", auth, roles(ADMIN, EMPRESA), AC.requireUsuarioAccess({ allowSelf: false, staffProfiles: [EMPRESA] }), V.cambioPerfil, usuarioController.actualizarPerfil);
usuarios.put("/:id/contrasenia", auth, roles(...TODOS), AC.requireUsuarioAccess({ allowSelf: true }), validateUpdateContrasenia, usuarioController.actualizarContrasenia);
usuarios.get("/:id/empresa", auth, roles(ADMIN, EMPRESA, MOSTRADOR), AC.requireUsuarioAccess({ staffProfiles: [EMPRESA, MOSTRADOR] }), usuarioEmpresaController.obtenerEmpresaDeUsuario);
usuarios.get("/:id/viajes", auth, roles(ADMIN, EMPRESA, MOSTRADOR, CHOFER), AC.requireUsuarioAccess({ staffProfiles: [EMPRESA, MOSTRADOR] }), viajesController.obtenerViajesPorChofer);
validateIdParams(usuarios, ["id"]);
router.use("/usuarios", usuarios);

/* ============================ EMPRESAS ============================ */
const empresas = express.Router();
const deSuEmpresa = (param = "id") => AC.requireSameEmpresa(param);
empresas.get("/", auth, roles(ADMIN), empresaController.obtenerEmpresas);
empresas.post("/", auth, roles(ADMIN), validateEmpresa, empresaController.crearEmpresa);
empresas.get("/:id", auth, roles(ADMIN, EMPRESA), deSuEmpresa(), empresaController.obtenerEmpresaId);
const updateEmpresa = [auth, roles(ADMIN, EMPRESA), deSuEmpresa(), validateUpdateEmpresa, empresaController.actualizarEmpresa];
empresas.patch("/:id", ...updateEmpresa);
empresas.put("/:id", ...updateEmpresa);
empresas.delete("/:id", auth, roles(ADMIN), empresaController.eliminarEmpresa);
empresas.put("/:id/dueno", auth, roles(ADMIN), validateAsignarDueno, empresaController.asignarDueno);
empresas.put("/:empresaId/comision", auth, roles(ADMIN), V.comisionEmpresa, pagoController.actualizarComisionEmpresa);

// Personal de la empresa
empresas.get("/:id/usuarios", auth, roles(ADMIN, EMPRESA, MOSTRADOR), deSuEmpresa(), usuarioEmpresaController.obtenerUsuariosPorEmpresa);
empresas.post("/:id/empleados", auth, roles(ADMIN, EMPRESA), deSuEmpresa(), paramToBody("id", "empresa_id"), validateEmpleado, usuarioController.registrarEmpleado);
empresas.put("/:empresaId/usuarios/:id", auth, roles(ADMIN, EMPRESA), deSuEmpresa("empresaId"), usuarioEmpresaController.asociarUsuarioEmpresa);
empresas.delete("/:empresaId/usuarios/:id", auth, roles(ADMIN), usuarioEmpresaController.desasociarUsuarioEmpresa);
empresas.get("/:id/choferes", auth, roles(ADMIN, EMPRESA, MOSTRADOR), deSuEmpresa(), usuarioController.obtenerUsuariosChoferPorEmpresa);

// Recursos de la empresa
empresas.get("/:id/transportes", auth, roles(ADMIN, EMPRESA, MOSTRADOR), deSuEmpresa(), transporteController.obtenerTransportesPorEmpresa);
empresas.get("/:id/viajes", auth, roles(ADMIN, EMPRESA, MOSTRADOR), deSuEmpresa(), viajesController.obtenerViajesPorEmpresa);
empresas.get("/:id/reservas", auth, roles(ADMIN, EMPRESA, MOSTRADOR), deSuEmpresa(), reservaController.obtenerReservasPorEmpresa);

// Reportes
const rep = [auth, roles(ADMIN, EMPRESA, MOSTRADOR), deSuEmpresa()];
empresas.get("/:id/reportes/top-clientes", ...rep, reportesController.obtenerClientesConVentasConfirmadasPorEmpresa);
empresas.get("/:id/reportes/ganancia-total", ...rep, reportesController.obtenerGananciaTotalPorEmpresa);
empresas.get("/:id/reportes/ganancia-por-viaje", ...rep, reportesController.obtenerGananciasPorViajePorEmpresa);
empresas.get("/:id/reportes/reservas-sin-pago", ...rep, reportesController.obtenerUsuariosConReservasSinVenta);
empresas.get("/:id/reportes/viajes-mas-reservados", ...rep, reportesController.obtenerViajesMasReservados);
empresas.get("/:id/reportes/viajes-por-transporte", ...rep, reportesController.obtenerViajesPorTransporte);
empresas.get("/:id/reportes/pasajeros", ...rep, reportesController.obtenerPasajerosPorEmpresa);

// Mercado Pago de la empresa
const mp = [auth, roles(ADMIN, EMPRESA), deSuEmpresa("empresaId")];
empresas.get("/:empresaId/mercado-pago/oauth-url", ...mp, pagoController.generarUrlOAuth);
empresas.put("/:empresaId/mercado-pago", ...mp, V.vincularMercadoPago, pagoController.vincularMercadoPago);
empresas.delete("/:empresaId/mercado-pago", ...mp, pagoController.desvincularMercadoPago);
validateIdParams(empresas, ["id", "empresaId"]);
router.use("/empresas", empresas);

/* =========================== TRANSPORTES ========================== */
const transportes = express.Router();
transportes.get("/", auth, roles(ADMIN, EMPRESA, MOSTRADOR), transporteController.obtenerTransportes);
transportes.post("/", auth, roles(ADMIN, EMPRESA, MOSTRADOR), V.empresaDelToken, validateMedioTransporte, transporteController.crearTransporte);
transportes.get("/:id", auth, roles(ADMIN, EMPRESA, MOSTRADOR), AC.requireTransporteAccess(), transporteController.obtenerTransportePorId);
transportes.put("/:id", auth, roles(ADMIN, EMPRESA, MOSTRADOR), AC.requireTransporteAccess(), V.empresaDelToken, validateUpdateTransporte, transporteController.actualizarTransporte);
transportes.delete("/:id", auth, roles(ADMIN, EMPRESA, MOSTRADOR), AC.requireTransporteAccess(), transporteController.eliminarTransporte);
transportes.get("/:id/viajes", auth, roles(ADMIN, EMPRESA, MOSTRADOR), AC.requireTransporteAccess(), transporteController.obtenerViajesPorTransporte);
transportes.get("/:id/estado", auth, roles(ADMIN, EMPRESA, MOSTRADOR), AC.requireTransporteAccess(), transporteController.verificarTransporteSinReservas);
validateIdParams(transportes, ["id"]);
router.use("/transportes", transportes);

/* ============================== VIAJES ============================ */
const viajes = express.Router();
viajes.get("/", auth, roles(ADMIN, EMPRESA, MOSTRADOR), V.filtroEmpresa, viajesController.obtenerViajes);
viajes.get("/disponibles", viajesController.obtenerViajesDisponibles); // búsqueda pública
viajes.post("/", auth, roles(EMPRESA, MOSTRADOR), validateViaje, transporteDelBody, viajesController.crearViaje);
viajes.get("/:id", auth, roles(...TODOS), viajesController.obtenerViajePorId);
viajes.put("/:id", auth, roles(EMPRESA, MOSTRADOR), AC.requireViajeAccess(), validateUpdateViaje, transporteDelBody, viajesController.actualizarViajes);
viajes.delete("/:id", auth, roles(EMPRESA, MOSTRADOR), AC.requireViajeAccess(), viajesController.eliminarViajes);
viajes.get("/:id/asientos", auth, roles(...TODOS), viajesController.obtenerAsientosOcupados);
viajes.get("/:id/pasajeros", auth, roles(ADMIN, ...STAFF), AC.requireViajeAccess(), reservaController.listarPasajerosPorViaje);
viajes.get("/:id/recorrido", auth, roles(ADMIN, ...STAFF), AC.requireViajeAccess(), viajesController.obtenerRecorrido);
// El chofer ve las reservas (para cobrar en efectivo al subir) solo de los viajes asignados a él.
viajes.get("/:id/reservas", auth, roles(ADMIN, EMPRESA, MOSTRADOR, CHOFER), AC.requireViajeAccess(undefined, { choferSoloAsignados: true }), reservaController.listarReservasPorViaje);
validateIdParams(viajes, ["id"]);
router.use("/viajes", viajes);

/* ============================= RESERVAS =========================== */
const reservas = express.Router();
reservas.get("/", auth, roles(ADMIN, CLIENTE, EMPRESA, MOSTRADOR), V.filtroEmpresa, reservaController.listarReservas);
reservas.post("/", auth, roles(ADMIN, CLIENTE, MOSTRADOR), V.normalizarPasajeros, prepararReserva, validateReserva, validatePasajero, reservaController.crearReserva);
reservas.get("/:id", auth, roles(ADMIN, CLIENTE, EMPRESA, MOSTRADOR), AC.requireReservaAccess(), reservaController.obtenerReservaPorId);
reservas.delete("/:id", auth, roles(ADMIN, CLIENTE, EMPRESA, MOSTRADOR), AC.requireReservaAccess(), reservaController.eliminarReserva);
reservas.get("/:id/pasajeros", auth, roles(ADMIN, CLIENTE, EMPRESA, MOSTRADOR), AC.requireReservaAccess(), reservaController.listarPasajerosPorReserva);
// Pagos de la reserva
const deLaReserva = AC.requireReservaAccess((req) => req.params.reservaId);
reservas.get("/:reservaId/pagos", auth, roles(ADMIN, CLIENTE, EMPRESA, MOSTRADOR), deLaReserva, pagoController.obtenerPagosPorReserva);
reservas.post("/:reservaId/pagos", paymentLimiter, auth, roles(ADMIN, CLIENTE, MOSTRADOR), deLaReserva, paramToBody("reservaId", "reserva_id"), pagoController.crearPreferencia);
reservas.get("/:reservaId/estado-pago", auth, roles(ADMIN, CLIENTE, EMPRESA, MOSTRADOR), deLaReserva, pagoController.obtenerEstadoPago);
reservas.get("/:id/venta", auth, roles(ADMIN, CLIENTE, MOSTRADOR), AC.requireReservaAccess(), ventasController.obtenerVentaDetalleGeneral);
reservas.get("/:id/comprobante", auth, roles(ADMIN, CLIENTE, MOSTRADOR), AC.requireReservaAccess(), reservaController.obtenerComprobante);
validateIdParams(reservas, ["id", "reservaId"]);
router.use("/reservas", reservas);

/* ============================= PASAJEROS ========================== */
const pasajeros = express.Router();
pasajeros.get("/:id", auth, roles(ADMIN, CLIENTE, EMPRESA, MOSTRADOR, CHOFER), AC.requirePasajeroAccess("id"), reservaController.listarPasajeroPorId);
pasajeros.put("/:id", auth, roles(ADMIN, CLIENTE, EMPRESA, MOSTRADOR), AC.requirePasajeroAccess("id"), validateUpdatePasajero, reservaController.actualizarReserva);
pasajeros.delete("/:id", auth, roles(ADMIN, CLIENTE, EMPRESA, MOSTRADOR), AC.requirePasajeroAccess("id"), reservaController.eliminarPasajero);
validateIdParams(pasajeros, ["id"]);
router.use("/pasajeros", pasajeros);

/* ============================== PAGOS ============================= */
const pagos = express.Router();
pagos.post("/webhook", pagoController.webhook); // Mercado Pago (firma x-signature)
pagos.get("/ipn", pagoController.webhook); // Mercado Pago IPN (legado)
pagos.get("/", auth, roles(ADMIN, EMPRESA), V.filtroCobros, pagoController.listarCobros);
pagos.get("/metricas", auth, roles(ADMIN), pagoController.obtenerMetricasComisiones);
pagos.get("/oauth/callback", pagoController.oauthCallback); // redirección del OAuth de Mercado Pago
router.use("/pagos", paymentLimiter, pagos);

/* ============================== VENTAS ============================ */
// Legado de la app móvil: el flujo actual registra los cobros en /reservas/:id/pagos.
const ventas = express.Router();
ventas.get("/", auth, roles(ADMIN), ventasController.obtenerVentas);
ventas.get("/:id", auth, roles(ADMIN), ventasController.obtenerVentasPorId);
// El chofer registra cobros solo de reservas de viajes asignados a él. No puede borrar pasajeros.
ventas.post("/", auth, roles(ADMIN, MOSTRADOR, CHOFER), V.crearVenta, AC.requireReservaAccess((req) => req.body?.reserva_id, { choferSoloAsignados: true }), ventasController.crearVenta);
validateIdParams(ventas, ["id"]);
router.use("/ventas", ventas);

/* ============================ UBICACIONES ========================= */
const ubicaciones = express.Router();
ubicaciones.get("/provincias", ubicacionController.obtenerProvincias);
ubicaciones.get("/provincias/:id", ubicacionController.obtenerProvinciasId);
ubicaciones.get("/localidades", ubicacionController.obtenerLocalidades);
ubicaciones.get("/localidades/:id", ubicacionController.obtenerLocalidadesId);
validateIdParams(ubicaciones, ["id"]);
router.use("/ubicaciones", ubicaciones);

/* ============================ GEO (mapas) ========================= */
// Sugerencias de calles y puntos del mapa (OpenStreetMap). Requiere sesión.
const geo = express.Router();
geo.get("/buscar", auth, V.geoBuscar, geoController.buscar);
geo.get("/reverse", auth, V.geoPunto, geoController.reverse);
geo.get("/localidad", auth, V.geoLocalidad, geoController.localidad);
router.use("/geo", geoLimiter, geo);

/* ========================== NOTIFICACIONES ======================== */
// Siempre las del usuario de la sesión: no hay forma de ver o tocar las de otro.
const notificaciones = express.Router();
const NC = notificacionController;
notificaciones.get("/", auth, roles(...TODOS), NC.listar);
notificaciones.patch("/", auth, roles(...TODOS), V.marcarLeida, NC.marcarTodas);
notificaciones.get("/no-leidas", auth, roles(...TODOS), NC.contarNoLeidas);
notificaciones.get("/clave-web", auth, roles(...TODOS), NC.claveWeb);
notificaciones.post("/dispositivos", pushLimiter, auth, roles(...TODOS), V.dispositivoPush, NC.registrarDispositivo);
notificaciones.delete("/dispositivos", auth, roles(...TODOS), V.tokenPush, NC.quitarDispositivo);
notificaciones.patch("/:id", auth, roles(...TODOS), V.marcarLeida, NC.marcarLeida);
validateIdParams(notificaciones, ["id"]);
router.use("/notificaciones", notificaciones);

module.exports = router;
