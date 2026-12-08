/**
 * Reglas de negocio de los servicios (base de datos simulada).
 */
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcrypt");
const { db } = require("./helpers/setup");

const fakeT = { LOCK: { UPDATE: "UPDATE" } };
beforeEach(() => {
  db.sequelize.transaction = async (fn) => fn(fakeT);
});

test("cancelar reserva devuelve solo los asientos de pasajeros activos", async () => {
  const reservaService = require("../services/reservaService");
  reservaService.getFullReservationDetails = async () => null;
  db.Reserva.findOne = async () => ({ id: 300, viajes_id: 200 });
  db.Reserva.update = async () => [1];
  db.Pasajeros.update = async () => [2]; // 2 activos; un 3º ya se había eliminado antes
  let devueltos = null;
  db.Viajes.increment = async (_f, opts) => { devueltos = opts.by; };
  await reservaService.delete(300);
  assert.equal(devueltos, 2);
});

test("crear reserva envía el email de confirmación (y no lo repite por idempotencia)", async () => {
  const reservaService = require("../services/reservaService");
  let notificado = null;
  reservaService.notifyReservationCreated = (id) => { notificado = id; };
  db.sequelize.transaction = async () => ({ id: 77, _creadaEnEstaTransaccion: true });
  await reservaService.create({ viajes_id: 200 }, []);
  assert.equal(notificado, 77);

  notificado = null;
  db.sequelize.transaction = async () => ({ id: 78 });
  await reservaService.create({ viajes_id: 200, idempotencyKey: "k" }, []);
  assert.equal(notificado, null);
});

test("cambiar capacidad del transporte respeta los asientos vendidos", async () => {
  const mt = require("../services/medioTransporteService");
  const actualizados = [];
  db.MedioTransporte.findOne = async () => ({ cantLugares: 20, update: async () => {} });
  db.Viajes.findAll = async () => [{ id: 200, update: async (d) => actualizados.push(d) }];
  db.Pasajeros.findAll = async () =>
    Array.from({ length: 15 }, (_, i) => ({ numeroAsiento: i < 14 ? i + 1 : 18 }));

  await assert.rejects(mt.update(100, { cantLugares: 16 }), { message: "CAPACITY_BELOW_OCCUPIED" });
  await mt.update(100, { cantLugares: 25 });
  assert.deepEqual(actualizados[0], { cantPasajeros: 10 });
});

test("pagos simulados solo con ALLOW_MOCK_PAYMENTS=true y nunca en producción", () => {
  const { mockPaymentsEnabled } = require("../services/pagoService");
  const env = { ...process.env };
  try {
    delete process.env.ALLOW_MOCK_PAYMENTS;
    assert.equal(mockPaymentsEnabled(), false);
    process.env.ALLOW_MOCK_PAYMENTS = "true";
    process.env.NODE_ENV = "development";
    assert.equal(mockPaymentsEnabled(), true);
    process.env.NODE_ENV = "production";
    assert.equal(mockPaymentsEnabled(), false);
  } finally {
    process.env = env;
  }
});

test("login: email sin verificar → EMAIL_NOT_VERIFIED; tokens guardados como hash", async () => {
  const authService = require("../services/authService");
  const hash = await bcrypt.hash("Secreta1!", 4);
  const usuario = { id: 5, contrasenia: hash, verificado: false, perfil_id: 2, UsuarioEmpresas: [] };
  const original = db.Usuario.scope;
  db.Usuario.scope = () => ({ findOne: async () => usuario });
  try {
    await assert.rejects(authService.login("ana", "Secreta1!"), { message: "EMAIL_NOT_VERIFIED" });
    await assert.rejects(authService.login("ana", "mala"), { message: "INVALID_PASSWORD" });
    usuario.verificado = true;
    const { token } = await authService.login("ana", "Secreta1!");
    assert.ok(token);
  } finally {
    db.Usuario.scope = original;
  }

  const { token, hash: tokenHash } = authService.newVerificationToken();
  assert.notEqual(token, tokenHash);
  assert.equal(tokenHash, authService.hashToken(token));
});

test("errores de base de datos → código HTTP correcto", () => {
  const { sendError } = require("../utils/responseHandler");
  const fakeRes = () => ({ req: {}, statusCode: 0, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } });
  const silence = [console.warn, console.error];
  console.warn = console.error = () => {};
  try {
    let res = fakeRes();
    sendError(res, "x", 500, { name: "SequelizeUniqueConstraintError", message: "dup", errors: [{ path: "email" }] });
    assert.equal(res.statusCode, 409);
    assert.equal(res.body.code, "DUPLICATE");
    res = fakeRes();
    sendError(res, "x", 500, { name: "SequelizeDatabaseError", message: 'invalid input syntax for type integer: "abc"' });
    assert.equal(res.statusCode, 400);
  } finally {
    [console.warn, console.error] = silence;
  }
});

test("los montos DECIMAL se exponen como número", () => {
  const viaje = db.Viajes.build({ precio: "1500.50" });
  assert.equal(viaje.get("precio"), 1500.5);
  assert.equal(typeof viaje.get({ plain: true }).precio, "number");
});

test("Usuario y Empresa no exponen secretos por defecto", () => {
  const opts = {};
  db.Usuario._injectScope(opts);
  for (const f of ["contrasenia", "tokenVerificacion", "recuperacionToken"]) {
    assert.ok(opts.attributes.exclude.includes(f), f);
  }
  const e = {};
  db.Empresa._injectScope(e);
  assert.ok(e.attributes.exclude.includes("mp_access_token"));
  assert.ok(e.attributes.exclude.includes("mp_refresh_token"));
});
