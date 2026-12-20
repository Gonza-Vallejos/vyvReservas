/**
 * Una misma persona (DNI) no puede viajar dos veces en el mismo viaje,
 * aunque sea en reservas distintas.
 */
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { Op } = require("sequelize");
const { TOKENS, startServer, db } = require("./helpers/setup");
const reservaService = require("../services/reservaService");
const { PasajeroYaEnViajeError } = require("../utils/AppError");

const persona = (dni, numeroAsiento) => ({
  nombre: "Ana", apellido: "Paz", dni, ubicacionOrigen: "A", ubicacionDestino: "B", numeroAsiento,
});

let api;
before(async () => { api = await startServer(); });
after(async () => { await api.close(); });

// DNI que ya tienen lugar en el viaje 200 (pasajero id → dni).
let enViaje;
let consultas;
let reservasCreadas;
const originales = {
  findAll: db.Pasajeros.findAll,
  update: db.Pasajeros.update,
  findOne: db.Pasajeros.findOne,
  transaction: db.sequelize.transaction,
  create: db.Reserva.create,
};
beforeEach(() => {
  enViaje = { 900: 30111222 };
  consultas = [];
  reservasCreadas = 0;
  db.Pasajeros.findOne = originales.findOne; // fixtures del control de acceso
  db.sequelize.transaction = async (fn) => fn({ LOCK: { UPDATE: "UPDATE" } });
  db.Reserva.create = async () => { reservasCreadas += 1; return { id: 1 }; };
  db.Pasajeros.findAll = async (opciones) => {
    consultas.push(opciones);
    const dnis = opciones.where.dni[Op.in];
    const excluir = opciones.where.id?.[Op.ne];
    return Object.entries(enViaje)
      .filter(([id, dni]) => dnis.includes(dni) && Number(id) !== excluir)
      .map(([, dni]) => ({ dni }));
  };
});
after(() => Object.assign(db.Pasajeros, { findAll: originales.findAll, update: originales.update, findOne: originales.findOne }));

test("crear: si un pasajero ya viaja en ese viaje, se rechaza y no se crea nada", async () => {
  await assert.rejects(
    reservaService.create({ viajes_id: 200, usuarios_id: 50 }, [persona(40555666, 1), persona(30111222, 2)]),
    (e) => e.code === "PASAJERO_YA_EN_VIAJE" && e.status === 400 && e.message.includes("30.111.222")
  );
  assert.equal(reservasCreadas, 0);
  // Busca solo en reservas activas de ESE viaje y entre pasajeros activos.
  const q = consultas[0];
  assert.equal(q.where.eliminado, "no");
  assert.deepEqual(q.include[0].where, { viajes_id: 200, eliminado: "no" });
  assert.deepEqual(q.where.dni[Op.in], [40555666, 30111222]);
});

test("verificación: los DNI 0 (reserva sin pasajeros) no cuentan", async () => {
  await reservaService.verificarPasajerosNoRepetidos(200, [0, "0"]);
  assert.equal(consultas.length, 0);
});

test("editar: cambiar el DNI al de alguien que ya viaja se rechaza; dejar el mismo DNI no consulta", async () => {
  db.Pasajeros.findOne = async () => ({ id: 400, dni: 12345678, reserva_id: 300, ubicacionOrigen: "A", ubicacionDestino: "B" });
  let actualizado = false;
  db.Pasajeros.update = async () => { actualizado = true; return [1]; };

  await assert.rejects(
    reservaService.updatePasajero(400, persona(30111222)),
    { code: "PASAJERO_YA_EN_VIAJE" }
  );
  assert.equal(actualizado, false);
  assert.equal(consultas[0].where.id[Op.ne], 400); // no se compara consigo mismo

  consultas = [];
  assert.equal(await reservaService.updatePasajero(400, persona(12345678)), true);
  assert.equal(consultas.length, 0);
});

test("editar: el mismo pasajero puede guardar su propio DNI aunque ya figure en el viaje", async () => {
  enViaje = { 400: 30111222 }; // es él mismo
  db.Pasajeros.findOne = async () => ({ id: 400, dni: 99999, reserva_id: 300, ubicacionOrigen: "A", ubicacionDestino: "B" });
  db.Pasajeros.update = async () => [1];
  assert.equal(await reservaService.updatePasajero(400, persona(30111222)), true);
});

/* ------------------------------- HTTP ------------------------------- */

test("POST /reservas con pasajero repetido → 400 PASAJERO_YA_EN_VIAJE (no 409: la web no vuelve a asientos)", async () => {
  const original = reservaService.create;
  reservaService.create = async () => { throw new PasajeroYaEnViajeError([30111222]); };
  try {
    const r = await api.request("POST", "/api/v1/reservas", {
      token: TOKENS.CLIENTE_A,
      body: { viajes_id: 200, personas: [persona(30111222)] },
    });
    assert.equal(r.status, 400);
    assert.equal(r.json.code, "PASAJERO_YA_EN_VIAJE");
    assert.match(r.json.message, /DNI 30\.111\.222 ya tiene un lugar en este viaje/);
  } finally {
    reservaService.create = original;
  }
});

test("PUT /pasajeros/:id con DNI repetido → 400 con el mensaje", async () => {
  const original = reservaService.updatePasajero;
  reservaService.updatePasajero = async () => { throw new PasajeroYaEnViajeError([30111222]); };
  // El validador de edición busca el pasajero y repetidos dentro de su reserva.
  const findByPk = db.Pasajeros.findByPk;
  db.Pasajeros.findByPk = async (id) => ({ id: Number(id), reserva_id: 300 });
  db.Pasajeros.findOne = async (opciones) => (opciones.where.dni ? null : originales.findOne(opciones));
  try {
    const r = await api.request("PUT", "/api/v1/pasajeros/400", {
      token: TOKENS.CLIENTE_A,
      body: persona(30111222),
    });
    assert.equal(r.status, 400);
    assert.equal(r.json.code, "PASAJERO_YA_EN_VIAJE");
  } finally {
    reservaService.updatePasajero = original;
    db.Pasajeros.findByPk = findByPk;
  }
});
