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

test("pasajeros y reservas de un viaje informan si están pagados", async () => {
  const reservaService = require("../services/reservaService");
  const pasajeros = await reservaService.getPasajerosByViaje(200);
  assert.deepEqual(pasajeros, [{ id: 400, nombre: "Ana", pagado: true }]);
  const [reserva] = await reservaService.getReservasByViaje(201);
  assert.equal(reserva.pagado, false);
  assert.equal(reserva.Pagos, undefined);
});

test("venta en mostrador: el servidor calcula todo y no se cobra dos veces", async () => {
  const ventasService = require("../services/ventasService");
  const orig = {
    tx: db.sequelize.transaction, vf: db.Ventas.findOne, pf: db.Pago.findOne, vk: db.Viajes.findByPk,
    pc: db.Pasajeros.count, vc: db.Ventas.create, dc: db.DetalleVenta.create, vp: db.Ventas.findByPk,
  };
  const creadas = {};
  db.sequelize.transaction = async (fn) => fn({ LOCK: { UPDATE: "UPDATE" } });
  db.Viajes.findByPk = async () => ({ id: 200, precio: 1500.5 });
  db.Pasajeros.count = async () => 2;
  db.Ventas.create = async (v) => (creadas.venta = { id: 9, ...v });
  db.DetalleVenta.create = async (d) => (creadas.detalle = d);
  db.Ventas.findByPk = async () => creadas.venta;
  try {
    db.Ventas.findOne = async () => ({ id: 1 });
    db.Pago.findOne = async () => null;
    await assert.rejects(ventasService.create({ reserva_id: 300, formaPago: "efectivo" }), { code: "VENTA_YA_REGISTRADA" });

    db.Ventas.findOne = async () => null;
    db.Pago.findOne = async () => ({ id: 5 });
    await assert.rejects(ventasService.create({ reserva_id: 300, formaPago: "efectivo" }), { code: "PAGO_YA_APROBADO" });

    db.Pago.findOne = async () => null;
    await ventasService.create({ reserva_id: 300, formaPago: "efectivo", descuento: 99999, totalVentas: 50 });
    assert.equal(creadas.venta.totalVentas, 2); // no se usa el totalVentas del cliente
    assert.deepEqual(
      { subTotal: creadas.detalle.subTotal, descuento: creadas.detalle.descuento, precioFinal: creadas.detalle.precioFinal },
      { subTotal: 3001, descuento: 3001, precioFinal: 0 } // el descuento no supera el subtotal
    );
  } finally {
    Object.assign(db.sequelize, { transaction: orig.tx });
    Object.assign(db.Ventas, { findOne: orig.vf, create: orig.vc, findByPk: orig.vp });
    db.Pago.findOne = orig.pf; db.Viajes.findByPk = orig.vk; db.Pasajeros.count = orig.pc; db.DetalleVenta.create = orig.dc;
  }
});

test("recorrido: el orden aproximado no deja paradas afuera y mejora un orden malo", () => {
  const { ordenarParadas, largo, enlacesGoogleMaps } = require("../utils/rutas");
  // Puntos sobre una recta (de oeste a este) mezclados; el destino queda al este.
  const puntos = [3, 0, 4, 1, 2].map((x) => ({ lat: -27.47, lng: -58.9 + x * 0.01 }));
  const fin = { lat: -27.47, lng: -58.7 };
  const orden = ordenarParadas(puntos, { fin });
  assert.deepEqual([...orden].sort(), [0, 1, 2, 3, 4]);
  // Lo óptimo es recorrerlos de oeste a este y salir hacia el destino.
  assert.deepEqual(orden.map((i) => puntos[i].lng.toFixed(2)), ["-58.90", "-58.89", "-58.88", "-58.87", "-58.86"]);
  assert.ok(largo(puntos, orden, { fin }) <= largo(puntos, [0, 1, 2, 3, 4], { fin }));

  // Enlaces de Google Maps: tramos encadenados de hasta 10 puntos.
  const muchos = Array.from({ length: 23 }, (_, i) => ({ lat: -27 - i * 0.01, lng: -58 }));
  const enlaces = enlacesGoogleMaps(muchos);
  assert.equal(enlaces.length, 3);
  assert.ok(enlaces[0].startsWith("https://www.google.com/maps/dir/?api=1"));
});

test("editar pasajero: conserva el punto si no cambió la dirección y lo borra si cambió", async () => {
  const reservaService = require("../services/reservaService");
  const originalFind = db.Pasajeros.findOne;
  const originalUpdate = db.Pasajeros.update;
  let cambios = null;
  db.Pasajeros.findOne = async () => ({ id: 1, ubicacionOrigen: "Junín 1200", ubicacionDestino: "Plaza Cabral" });
  db.Pasajeros.update = async (c) => { cambios = c; return [1]; };
  try {
    const base = { nombre: "Ana", apellido: "Paz", dni: 1234567 };
    await reservaService.updatePasajero(1, { ...base, ubicacionOrigen: "Junín 1200", ubicacionDestino: "Plaza Cabral" });
    assert.equal("origenLat" in cambios, false);
    assert.equal("destinoLat" in cambios, false);

    await reservaService.updatePasajero(1, { ...base, ubicacionOrigen: "Salta 500", ubicacionDestino: "Plaza Cabral" });
    assert.equal(cambios.origenLat, null);
    assert.equal("destinoLat" in cambios, false);

    await reservaService.updatePasajero(1, { ...base, ubicacionOrigen: "Salta 500", ubicacionDestino: "Plaza Cabral", origenLat: -27.47, origenLng: -58.83 });
    assert.equal(cambios.origenLat, -27.47);
    assert.equal(cambios.origenLng, -58.83);
  } finally {
    db.Pasajeros.findOne = originalFind;
    db.Pasajeros.update = originalUpdate;
  }
});
