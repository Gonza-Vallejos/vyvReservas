/**
 * Validación de entrada, formato de errores, paginación y páginas de auth.
 */
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { TOKENS, startServer } = require("./helpers/setup");

const reservaService = require("../services/reservaService");
const viajesService = require("../services/viajesService");
reservaService.create = async () => ({ id: 999 });
reservaService.getByUsuario = async () => [];
let paginacionRecibida;
viajesService.getAvailable = async (o, d, f, pagination) => {
  paginacionRecibida = pagination;
  return pagination ? { rows: [{ id: 1 }], count: 45 } : [{ id: 1 }];
};

let api;
before(async () => { api = await startServer(); });
after(async () => { await api.close(); });

const persona = { nombre: "Ana", apellido: "Paz", dni: 1234567, ubicacionOrigen: "A", ubicacionDestino: "B" };

test("formato único de error de validación", async () => {
  const res = await api.request("POST", "/api/v1/auth/login", { body: { usuario: { $gt: "" }, contrasenia: "x" } });
  assert.equal(res.status, 400);
  assert.equal(res.json.success, false);
  assert.equal(res.json.code, "VALIDATION_ERROR");
  assert.equal(typeof res.json.message, "string");
  assert.equal(res.json.errors[0].field, "usuario");
  assert.equal(res.json.errors[0].msg, res.json.message);
  assert.deepEqual(res.json.errores, res.json.errors); // alias temporal para los front actuales
});

const invalidos = [
  ["id no numérico en ruta → 400", "GET", "/api/v1/empresas/abc", "EMPRESA_1"],
  ["access token MP con formato inválido", "PUT", "/api/v1/empresas/1/mercado-pago", "EMPRESA_1", { accessToken: "hola" }],
  ["MP sin code ni accessToken", "PUT", "/api/v1/empresas/1/mercado-pago", "EMPRESA_1", {}],
  ["comisión fuera de rango", "PUT", "/api/v1/empresas/1/comision", "ADMIN", { comisionPorcentaje: 150 }],
  ["contraseña nueva débil", "PUT", "/api/v1/usuarios/50/contrasenia", "CLIENTE_A", { contraseniaActual: "a", nuevaContrasenia: "123" }],
  ["reset con contraseña débil", "POST", `/api/v1/auth/resetear-contrasenia/${"a".repeat(64)}`, null, { nuevaContrasenia: "123" }],
  ["recuperar contraseña sin email válido", "POST", "/api/v1/auth/recuperar-contrasenia", null, { email: "no-es-email" }],
  ["pasajero con nombre no-texto", "POST", "/api/v1/reservas", "CLIENTE_A", { viajes_id: 200, personas: [{ ...persona, nombre: ["x"] }] }],
  ["más de 60 pasajeros", "POST", "/api/v1/reservas", "CLIENTE_A", { viajes_id: 200, personas: Array.from({ length: 61 }, (_, i) => ({ ...persona, dni: 1000 + i })) }],
  ["DNI duplicado en la reserva", "POST", "/api/v1/reservas", "CLIENTE_A", { viajes_id: 200, personas: [persona, persona] }],
  ["registro sin contraseña", "POST", "/api/v1/usuarios", null, { nombre: "A", apellido: "B", dni: 1, telefono: "3794000000", email: "a@b.com", usuario: "abcd" }],
  ["registro sin aceptar términos", "POST", "/api/v1/usuarios", null, { nombre: "Ana", apellido: "Paz", dni: 30111222, telefono: "3794000000", email: "ana@b.com", usuario: "anapaz", contrasenia: "Abcdef1!" }],
  ["registro con aceptaTerminos=false", "POST", "/api/v1/usuarios", null, { nombre: "Ana", apellido: "Paz", dni: 30111222, telefono: "3794000000", email: "ana@b.com", usuario: "anapaz", contrasenia: "Abcdef1!", aceptaTerminos: false }],
  ["empleado con perfil inválido", "POST", "/api/v1/empresas/1/empleados", "EMPRESA_1", { nombre: "A", apellido: "B", dni: 1, email: "a@b.com", perfil_id: 1, contrasenia: "Abcdef1!" }],
];
for (const [desc, method, url, who, body] of invalidos) {
  test(`400: ${desc}`, async () => {
    const res = await api.request(method, url, { token: TOKENS[who], body });
    assert.equal(res.status, 400, res.text.slice(0, 300));
    assert.equal(res.json.code, "VALIDATION_ERROR");
  });
}

test("la reserva acepta 'pasajeros' además de 'personas'", async () => {
  const res = await api.request("POST", "/api/v1/reservas", { token: TOKENS.CLIENTE_A, body: { viajes_id: 200, pasajeros: [persona] } });
  assert.equal(res.status, 201, res.text);
});

test("v1 pagina por defecto y devuelve meta", async () => {
  const res = await api.request("GET", "/api/v1/viajes/disponibles?page=2&limit=10");
  assert.equal(res.status, 200);
  assert.deepEqual(paginacionRecibida, { page: 2, limit: 10, offset: 10 });
  assert.ok(Array.isArray(res.json.data));
  assert.deepEqual(res.json.meta, { page: 2, limit: 10, total: 45, totalPages: 5 });
});

test("v1 limita el tamaño de página a 100", async () => {
  await api.request("GET", "/api/v1/viajes/disponibles?limit=5000");
  assert.equal(paginacionRecibida.limit, 100);
});

test("sin ?page también se pagina (20 por defecto)", async () => {
  await api.request("GET", "/api/v1/viajes/disponibles");
  assert.deepEqual(paginacionRecibida, { page: 1, limit: 20, offset: 0 });
});

test("abrir-app: rechaza tokens con código y usa nonce CSP", async () => {
  const malo = await api.request("GET", `/api/v1/auth/abrir-app/${encodeURIComponent("x';alert(1);//")}`);
  assert.equal(malo.status, 400);
  const ok = await api.request("GET", `/api/v1/auth/abrir-app/${"a".repeat(64)}`);
  assert.equal(ok.status, 200);
  const nonce = /nonce-([^']+)/.exec(ok.headers.get("content-security-policy"))?.[1];
  assert.ok(nonce && ok.text.includes(`nonce="${nonce}"`));
});

test("/health responde ok", async () => {
  const res = await api.request("GET", "/health");
  assert.equal(res.status, 200);
  assert.equal(res.json.status, "ok");
});

test("404 con formato estándar", async () => {
  const res = await api.request("GET", "/api/v1/no-existe");
  assert.equal(res.status, 404);
  assert.equal(res.json.success, false);
});

test("JSON mal formado → 400", async () => {
  const res = await fetch(`http://127.0.0.1:${api.server.address().port}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{malformado",
  });
  assert.equal(res.status, 400);
});
