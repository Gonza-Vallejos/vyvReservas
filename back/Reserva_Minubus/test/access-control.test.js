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
const cobrosService = require("../services/cobrosService");
const recorridoService = require("../services/recorridoService");
const geoService = require("../services/geoService");
const ventasService = require("../services/ventasService");
let ultimaVenta = null;
ventasService.create = async (data) => { ultimaVenta = data; return { id: 1, ...data }; };

let ultimaReserva = null;
reservaService.getById = async (id) => ({ id: Number(id) });
reservaService.create = async (data) => { ultimaReserva = data; return { id: 999 }; };
reservaService.delete = async () => true;
reservaService.getByUsuario = async (id) => [{ usuarioConsultado: id }];
reservaService.getReservasByEmpresa = async (id) => [{ empresaConsultada: id }];
reservaService.getAll = async (_p, filtro = {}) => (filtro.empresaId ? [{ adminFiltra: filtro.empresaId }] : [{ todas: true }]);
usuarioService.getById = async (id) => ({ id: Number(id) });
usuarioService.update = async () => true;
empresaService.getById = async (id) => ({ id: Number(id) });
pagoService.configurarCredencialesEmpresa = async (id) => ({ empresaId: id });
pagoService.obtenerEstadoPago = async (id) => ({ reservaId: id });
pagoService.procesarWebhook = async () => ({});
viajesService.getByChofer = async () => [];
viajesService.getAvailable = async () => [];
reportesService.getGananciaTotal = async () => ({ totalGanancia: 0 });
recorridoService.getRecorrido = async (id) => ({ viaje: { id: Number(id) }, paradas: [] });
let ultimaBusquedaGeo = null;
geoService.buscar = async (q, opciones) => { ultimaBusquedaGeo = { q, ...opciones }; return [{ direccion: "Junín 1200", lat: -27.47, lng: -58.83 }]; };
let ultimoFiltroCobros = null;
cobrosService.listar = async (filtro) => {
  ultimoFiltroCobros = filtro;
  return { rows: [], count: 0, resumen: { cobrado: 0 }, porDia: [] };
};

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
  // Endpoints de la app móvil
  ["empresa ve reservas de SU viaje", "GET", "/api/v1/viajes/200/reservas", "EMPRESA_1", 200],
  ["empresa NO ve reservas de viaje ajeno", "GET", "/api/v1/viajes/201/reservas", "EMPRESA_1", 403],
  ["cliente NO ve reservas de un viaje", "GET", "/api/v1/viajes/200/reservas", "CLIENTE_A", 403],
  ["empresa NO ve pasajeros de otra empresa", "GET", "/api/v1/empresas/2/reportes/pasajeros", "EMPRESA_1", 403],
  ["cliente NO ve reportes", "GET", "/api/v1/empresas/1/reportes/viajes-mas-reservados", "CLIENTE_A", 403],
  // Recorrido del viaje
  ["chofer ve el recorrido de un viaje de su empresa", "GET", "/api/v1/viajes/200/recorrido", "CHOFER_1", 200],
  ["empresa ve el recorrido de SU viaje", "GET", "/api/v1/viajes/200/recorrido", "EMPRESA_1", 200],
  ["empresa NO ve el recorrido de un viaje ajeno", "GET", "/api/v1/viajes/201/recorrido", "EMPRESA_1", 403],
  ["cliente NO ve recorridos", "GET", "/api/v1/viajes/200/recorrido", "CLIENTE_A", 403],
  ["admin ve cualquier recorrido", "GET", "/api/v1/viajes/201/recorrido", "ADMIN", 200],
  // Chofer: reservas y cobros solo de los viajes asignados a él
  ["chofer ve reservas de SU viaje asignado", "GET", "/api/v1/viajes/200/reservas", "CHOFER_1", 200],
  ["chofer NO ve reservas de otro viaje de su empresa", "GET", "/api/v1/viajes/202/reservas", "CHOFER_1", 403],
  ["chofer NO ve reservas de viaje de otra empresa", "GET", "/api/v1/viajes/201/reservas", "CHOFER_1", 403],
  ["mostrador sigue viendo reservas de cualquier viaje de su empresa", "GET", "/api/v1/viajes/202/reservas", "MOSTRADOR_1", 200],
  ["chofer cobra reserva de SU viaje asignado", "POST", "/api/v1/ventas", "CHOFER_1", 201, { reserva_id: 300, formaPago: "Efectivo" }],
  ["mostrador cobra reserva de cualquier viaje de su empresa", "POST", "/api/v1/ventas", "MOSTRADOR_1", 201, { reserva_id: 302, formaPago: "Efectivo" }],
  ["chofer NO cobra reserva de otro viaje de su empresa", "POST", "/api/v1/ventas", "CHOFER_1", 403, { reserva_id: 302, formaPago: "Efectivo" }],
  ["chofer NO cobra reserva de otra empresa", "POST", "/api/v1/ventas", "CHOFER_1", 403, { reserva_id: 301, formaPago: "Efectivo" }],
  ["chofer NO borra pasajeros", "DELETE", "/api/v1/pasajeros/400", "CHOFER_1", 403],
  ["empresa (dueño) sigue sin registrar cobros", "POST", "/api/v1/ventas", "EMPRESA_1", 403, { reserva_id: 300, formaPago: "Efectivo" }],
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
test("admin puede filtrar los listados por empresa (?empresaId=)", async () => {
  const admin = await api.request("GET", "/api/v1/reservas?empresaId=7", { token: TOKENS.ADMIN });
  assert.deepEqual(admin.json.data, [{ adminFiltra: 7 }]);
  // Para una empresa el filtro no cambia nada: siempre ve solo lo suyo.
  const empresa = await api.request("GET", "/api/v1/reservas?empresaId=7", { token: TOKENS.EMPRESA_1 });
  assert.deepEqual(empresa.json.data, [{ empresaConsultada: 1 }]);
  for (const url of ["/api/v1/reservas?empresaId=abc", "/api/v1/viajes?empresaId=0", "/api/v1/usuarios?empresaId=-1"]) {
    const res = await api.request("GET", url, { token: TOKENS.ADMIN });
    assert.equal(res.status, 400, url);
  }
});

test("la API vieja ya no existe (salvo el webhook de Mercado Pago)", async () => {
  for (const url of ["/api/reserva/300", "/api/empresa/1", "/api/usuarios", "/reserva/300"]) {
    const res = await api.request("GET", url, { token: TOKENS.ADMIN });
    assert.equal(res.status, 404, url);
  }
  const webhook = await api.request("POST", "/api/pagos/webhook?data.id=1&type=payment", { body: { type: "payment", data: { id: "1" } } });
  assert.equal(webhook.status, 401); // existe y exige firma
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

test("OAuth de Mercado Pago: el state firmado no se puede falsificar", async () => {
  const pagoService = require("../services/pagoService");
  const state = pagoService.firmarEstadoOAuth(1);
  assert.equal(pagoService.verificarEstadoOAuth(state), 1);
  assert.equal(pagoService.verificarEstadoOAuth(state.replace(/^1\./, "2.")), null); // otra empresa
  assert.equal(pagoService.verificarEstadoOAuth("2"), null); // formato viejo (sin firma)
  assert.equal(pagoService.verificarEstadoOAuth(pagoService.firmarEstadoOAuth(1, Date.now() - 60 * 60 * 1000)), null); // vencido

  const res = await api.request("GET", "/api/v1/pagos/oauth/callback?code=abc&state=2", { redirect: "manual" });
  assert.equal(res.status, 302);
  assert.match(res.headers.get("location"), /\/dashboard\?mp=estado-invalido$/);
});

test("cambio de perfil: reglas por rol", async () => {
  const { db } = require("./helpers/setup");
  const cambios = [];
  const original = db.Usuario.update;
  db.Usuario.update = async (values, opts) => { cambios.push([opts.where.id, values.perfil_id]); return [1]; };
  try {
    const put = (id, who, perfilId) => api.request("PUT", `/api/v1/usuarios/${id}/perfil`, { token: TOKENS[who], body: { perfilId } });
    assert.equal((await put(60, "EMPRESA_1", 1)).status, 400); // nadie asigna admin
    assert.equal((await put(61, "EMPRESA_1", 3)).status, 403); // chofer de otra empresa
    assert.equal((await put(60, "EMPRESA_1", 5)).status, 403); // el dueño no crea dueños
    assert.equal((await put(1, "ADMIN", 2)).status, 403); // no se toca a un admin
    assert.equal((await put(60, "CLIENTE_A", 3)).status, 403); // un cliente no cambia perfiles
    assert.deepEqual(cambios, []);
    assert.equal((await put(60, "EMPRESA_1", 3)).status, 200); // chofer → mostrador de su empresa
    assert.deepEqual(cambios, [[60, 3]]);
  } finally {
    db.Usuario.update = original;
  }
});

test("GET /api/v1/pagos: admin filtra por empresa; la empresa ve solo lo suyo", async () => {
  const admin = await api.request("GET", "/api/v1/pagos?desde=2026-11-01&hasta=2026-11-30&estado=rechazado&empresaId=7", { token: TOKENS.ADMIN });
  assert.equal(admin.status, 200, admin.text);
  assert.deepEqual(ultimoFiltroCobros, { desde: "2026-11-01", hasta: "2026-11-30", estado: "rechazado", tipo: undefined, empresaId: 7, registradoPor: undefined });
  assert.ok(admin.json.resumen && Array.isArray(admin.json.porDia) && admin.json.meta);

  const empresa = await api.request("GET", "/api/v1/pagos?empresaId=7", { token: TOKENS.EMPRESA_1 });
  assert.equal(empresa.status, 200, empresa.text);
  assert.equal(ultimoFiltroCobros.empresaId, 1);

  const cliente = await api.request("GET", "/api/v1/pagos", { token: TOKENS.CLIENTE_A });
  assert.equal(cliente.status, 403);

  const porPersona = await api.request("GET", "/api/v1/pagos?registradoPor=60", { token: TOKENS.EMPRESA_1 });
  assert.equal(porPersona.status, 200, porPersona.text);
  assert.equal(ultimoFiltroCobros.registradoPor, 60);

  for (const q of ["desde=11-2026", "desde=2026-11-30&hasta=2026-11-01", "estado=raro", "tipo=efectivo", "registradoPor=abc"]) {
    const res = await api.request("GET", `/api/v1/pagos?${q}`, { token: TOKENS.ADMIN });
    assert.equal(res.status, 400, q);
  }
});

test("GET /api/v1/geo/buscar: pide sesión y valida el texto", async () => {
  const sinSesion = await api.request("GET", "/api/v1/geo/buscar?q=junin");
  assert.equal(sinSesion.status, 401);
  const corto = await api.request("GET", "/api/v1/geo/buscar?q=ju", { token: TOKENS.CLIENTE_A });
  assert.equal(corto.status, 400);
  const ok = await api.request("GET", "/api/v1/geo/buscar?q=junin%201200&cerca=Corrientes", { token: TOKENS.CLIENTE_A });
  assert.equal(ok.status, 200, ok.text);
  assert.deepEqual(ultimaBusquedaGeo, { q: "junin 1200", cerca: "Corrientes" });
  assert.equal(ok.json.data[0].direccion, "Junín 1200");
  const malPunto = await api.request("GET", "/api/v1/geo/reverse?lat=200&lng=0", { token: TOKENS.CLIENTE_A });
  assert.equal(malPunto.status, 400);
});

test("la venta guarda quién la registró (del token, no del cuerpo)", async () => {
  const res = await api.request("POST", "/api/v1/ventas", { token: TOKENS.CHOFER_1, body: { reserva_id: 300, formaPago: "Efectivo", usuario_id: 999 } });
  assert.equal(res.status, 201, res.text);
  assert.equal(ultimaVenta.usuario_id, 60);
  const mostrador = await api.request("POST", "/api/v1/ventas", { token: TOKENS.MOSTRADOR_1, body: { reserva_id: 302, formaPago: "Transferencia" } });
  assert.equal(mostrador.status, 201, mostrador.text);
  assert.equal(ultimaVenta.usuario_id, 71);
});
