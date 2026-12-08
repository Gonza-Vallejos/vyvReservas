/**
 * Control de acceso por recurso (IDOR) en /api/v1 y en las rutas viejas.
 */
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { TOKENS, startServer } = require("./helpers/setup");

// Servicios simulados: solo interesa si la request llega o no al controlador.
const reservaService = require("../services/reservaService");
const usuarioService = require("../services/usuarioService");
const empresaService = require("../services/empresaService");
const pagoService = require("../services/pagoService");
const viajesService = require("../services/viajesService");
const reportesService = require("../services/reportesService");

let ultimaReserva = null;
reservaService.getById = async (id) => ({ id: Number(id) });
reservaService.create = async (data) => { ultimaReserva = data; return { id: 999 }; };
reservaService.delete = async () => true;
reservaService.getByUsuario = async (id) => [{ usuarioConsultado: id }];
reservaService.getReservasByEmpresa = async (id) => [{ empresaConsultada: id }];
reservaService.getAll = async () => [{ todas: true }];
usuarioService.getById = async (id) => ({ id: Number(id) });
usuarioService.update = async () => true;
empresaService.getById = async (id) => ({ id: Number(id) });
pagoService.configurarCredencialesEmpresa = async (id) => ({ empresaId: id });
pagoService.obtenerEstadoPago = async (id) => ({ reservaId: id });
pagoService.procesarWebhook = async () => ({});
viajesService.getByChofer = async () => [];
viajesService.getAvailable = async () => [];
reportesService.getGananciaTotal = async () => ({ totalGanancia: 0 });

let api;
before(async () => { api = await startServer(); });
after(async () => { await api.close(); });

const persona = { nombre: "Ana", apellido: "Paz", dni: 1234567, ubicacionOrigen: "A", ubicacionDestino: "B" };

const casos = [
  // [descripción, método, url, token, status esperado, body]
  // Reservas
  ["cliente ve SU reserva", "GET", "/api/v1/reservas/300", "CLIENTE_A", 200],
  ["cliente NO ve reserva ajena", "GET", "/api/v1/reservas/301", "CLIENTE_A", 403],
  ["cliente NO cancela reserva ajena", "DELETE", "/api/v1/reservas/301", "CLIENTE_A", 403],
  ["empresa ve reserva de su empresa", "GET", "/api/v1/reservas/300", "EMPRESA_1", 200],
  ["empresa NO ve reserva de otra empresa", "GET", "/api/v1/reservas/301", "EMPRESA_1", 403],
  ["reserva inexistente → 404", "GET", "/api/v1/reservas/999", "ADMIN", 404],
  ["chofer NO ve pasajeros de viaje ajeno", "GET", "/api/v1/viajes/201/pasajeros", "CHOFER_1", 403],
  ["cliente NO edita pasajero ajeno", "PUT", "/api/v1/pasajeros/401", "CLIENTE_A", 403, { ...persona }],
  ["mostrador NO reserva en viaje de otra empresa", "POST", "/api/v1/reservas", "MOSTRADOR_1", 403, { usuarios_id: 51, viajes_id: 201, personas: [persona] }],
  // Usuarios
  ["cliente ve su usuario", "GET", "/api/v1/usuarios/50", "CLIENTE_A", 200],
  ["cliente NO ve otro usuario", "GET", "/api/v1/usuarios/51", "CLIENTE_A", 403],
  ["mostrador NO lista usuarios", "GET", "/api/v1/usuarios", "MOSTRADOR_1", 403],
  ["empresa NO edita al admin", "PATCH", "/api/v1/usuarios/1", "EMPRESA_1", 403, { email: "x@x.com", telefono: "3794000000" }],
  ["empresa NO edita empleado ajeno", "PATCH", "/api/v1/usuarios/61", "EMPRESA_1", 403, { telefono: "3794000000" }],
  ["empresa NO borra al admin", "DELETE", "/api/v1/usuarios/1", "EMPRESA_1", 403],
  ["cliente NO cambia contraseña ajena", "PUT", "/api/v1/usuarios/51/contrasenia", "CLIENTE_A", 403, { contraseniaActual: "a", nuevaContrasenia: "Abcdef1!" }],
  ["empresa NO ve viajes de chofer de otra empresa", "GET", "/api/v1/usuarios/61/viajes", "EMPRESA_1", 403],
  ["chofer NO ve viajes de otro chofer", "GET", "/api/v1/usuarios/61/viajes", "CHOFER_1", 403],
  ["chofer ve sus viajes", "GET", "/api/v1/usuarios/60/viajes", "CHOFER_1", 200],
  // Empresas y Mercado Pago
  ["empresa ve SU empresa", "GET", "/api/v1/empresas/1", "EMPRESA_1", 200],
  ["empresa NO ve otra empresa", "GET", "/api/v1/empresas/2", "EMPRESA_1", 403],
  ["empresa NO vincula MP de otra", "PUT", "/api/v1/empresas/2/mercado-pago", "EMPRESA_1", 403, { accessToken: "APP_USR-1234567890-abc" }],
  ["empresa vincula MP propio", "PUT", "/api/v1/empresas/1/mercado-pago", "EMPRESA_1", 200, { accessToken: "APP_USR-1234567890-abc" }],
  ["empresa NO ve reportes de otra", "GET", "/api/v1/empresas/2/reportes/ganancia-total", "EMPRESA_1", 403],
  ["empresa NO da de alta empleados en otra", "POST", "/api/v1/empresas/2/empleados", "EMPRESA_1", 403, {}],
  ["empresa NO borra viaje de otra", "DELETE", "/api/v1/viajes/201", "EMPRESA_1", 403],
  // Pagos
  ["cliente NO consulta pago ajeno", "GET", "/api/v1/reservas/301/estado-pago", "CLIENTE_A", 403],
  ["cliente consulta pago propio", "GET", "/api/v1/reservas/300/estado-pago", "CLIENTE_A", 200],
  ["cliente NO paga reserva ajena", "POST", "/api/v1/reservas/301/pagos", "CLIENTE_A", 403],
  // Rutas viejas (siguen protegidas)
  ["[legado] cliente NO ve reserva ajena", "GET", "/api/reserva/301", "CLIENTE_A", 403],
  ["[legado] ruta antes abierta ahora exige perfil", "GET", "/api/reserva/listarPasajeroPorViaje/200", "CLIENTE_A", 403],
  ["[legado] empresa NO ve otra empresa", "GET", "/api/empresa/2", "EMPRESA_1", 403],
  ["[legado] empresa NO vincula MP de otra", "POST", "/api/pagos/oauth/vincular/2", "EMPRESA_1", 403, { accessToken: "APP_USR-1234567890-abc" }],
];

for (const [desc, method, url, who, esperado, body] of casos) {
  test(desc, async () => {
    const res = await api.request(method, url, { token: TOKENS[who], body });
    assert.equal(res.status, esperado, `${method} ${url} → ${res.status} ${res.text.slice(0, 200)}`);
  });
}

test("cliente que manda usuarios_id ajeno reserva a SU nombre", async () => {
  ultimaReserva = null;
  const res = await api.request("POST", "/api/v1/reservas", {
    token: TOKENS.CLIENTE_A,
    body: { usuariosId: 51, viajesId: 200, personas: [persona] }, // camelCase también se acepta
  });
  assert.equal(res.status, 201, res.text);
  assert.equal(ultimaReserva.usuarios_id, 50);
  assert.equal(ultimaReserva.viajes_id, 200);
});

test("GET /api/v1/reservas filtra según quién pregunta", async () => {
  const cliente = await api.request("GET", "/api/v1/reservas", { token: TOKENS.CLIENTE_A });
  assert.deepEqual(cliente.json.data, [{ usuarioConsultado: 50 }]);
  const empresa = await api.request("GET", "/api/v1/reservas", { token: TOKENS.EMPRESA_1 });
  assert.deepEqual(empresa.json.data, [{ empresaConsultada: 1 }]);
  const admin = await api.request("GET", "/api/v1/reservas", { token: TOKENS.ADMIN });
  assert.deepEqual(admin.json.data, [{ todas: true }]);
});

test("las rutas viejas avisan que están obsoletas", async () => {
  const res = await api.request("GET", "/api/reserva/300", { token: TOKENS.CLIENTE_A });
  assert.equal(res.headers.get("deprecation"), "true");
  const v1 = await api.request("GET", "/api/v1/reservas/300", { token: TOKENS.CLIENTE_A });
  assert.equal(v1.headers.get("deprecation"), null);
});

test("webhook: sin firma → 401, con firma válida → 200", async () => {
  const url = "/api/v1/pagos/webhook?data.id=123&type=payment";
  const body = { type: "payment", data: { id: "123" } };
  const sinFirma = await api.request("POST", url, { body });
  assert.equal(sinFirma.status, 401);

  const ts = "1700000000";
  const requestId = "req-1";
  const v1 = crypto.createHmac("sha256", "whsecret").update(`id:123;request-id:${requestId};ts:${ts};`).digest("hex");
  const conFirma = await api.request("POST", url, { body, headers: { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": requestId } });
  assert.equal(conFirma.status, 200);
});

test("sin token → 401", async () => {
  const res = await api.request("GET", "/api/v1/reservas");
  assert.equal(res.status, 401);
});
