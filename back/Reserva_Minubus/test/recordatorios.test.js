/**
 * Recordatorios automáticos (viaje mañana / pago pendiente) y su endpoint de cron.
 */
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { Op } = require("sequelize");
const { startServer, db } = require("./helpers/setup");
const recordatorioService = require("../services/recordatorioService");
const notificacionService = require("../services/notificacionService");

const SECRETO = "s".repeat(40);
const VIAJE = (fecha) => ({
  origenLocalidad: "Corrientes",
  destinoLocalidad: "Resistencia",
  fechaViaje: `${fecha}T00:00:00.000Z`,
  horarioSalida: "07:30:00",
});
const HACE_UN_DIA = new Date("2026-12-19T12:00:00Z");

let api;
before(async () => { api = await startServer(); });
after(async () => { await api.close(); });

// Reservas por rango de fechas del viaje; lo que se notificó.
let reservasPorDia;
let enviados;
let rangosPedidos;
beforeEach(() => {
  reservasPorDia = {};
  enviados = [];
  rangosPedidos = [];
  db.Reserva.findAll = async ({ include }) => {
    const { [Op.gte]: desde, [Op.lt]: hasta } = include[0].where.fechaViaje;
    rangosPedidos.push([desde.toISOString(), hasta.toISOString()]);
    return Object.entries(reservasPorDia)
      .filter(([dia]) => Date.parse(`${dia}T00:00:00Z`) >= desde.getTime() && Date.parse(`${dia}T00:00:00Z`) < hasta.getTime())
      .flatMap(([, rs]) => rs);
  };
  notificacionService.notificar = async (usuarioId, aviso) => { enviados.push({ usuarioId, ...aviso }); return { id: 1 }; };
});

test("fuera de horario (8 h de Argentina) no manda nada", async () => {
  reservasPorDia["2026-12-21"] = [{ id: 1, usuarios_id: 50, Viaje: VIAJE("2026-12-21") }];
  const r = await recordatorioService.ejecutar(new Date("2026-12-20T11:00:00Z")); // 08:00 ART
  assert.equal(r.ejecutado, false);
  assert.equal(enviados.length, 0);
});

test("mañana viajás: con asientos y aviso de pago solo si falta pagar", async () => {
  reservasPorDia["2026-12-21"] = [
    { id: 1, usuarios_id: 50, Viaje: VIAJE("2026-12-21"), Pasajeros: [{ numeroAsiento: 4 }, { numeroAsiento: 3 }], Pagos: [], Ventas: [] },
    { id: 2, usuarios_id: 51, Viaje: VIAJE("2026-12-21"), Pasajeros: [{ numeroAsiento: 7 }], Pagos: [{ estado: "aprobado" }], Ventas: [] },
    { id: 3, usuarios_id: 52, Viaje: VIAJE("2026-12-21"), Pasajeros: [{ numeroAsiento: 9 }], Pagos: [], Ventas: [{ id: 5 }] },
  ];
  const r = await recordatorioService.ejecutar(new Date("2026-12-20T15:00:00Z")); // 12:00 ART
  assert.equal(r.viajeManana, 3);
  const [a, b, c] = enviados;
  assert.equal(a.tipo, "viaje_manana");
  assert.equal(a.reservaId, 1);
  assert.equal(a.mensaje, "Corrientes → Resistencia · lun 21/12, 07:30 h · Asientos 3 y 4 · Falta abonar el pasaje");
  assert.equal(b.mensaje, "Corrientes → Resistencia · lun 21/12, 07:30 h · Asiento 7");
  assert.ok(!c.mensaje.includes("Falta abonar")); // cobrada en mostrador
});

test("a las 21:30 de Argentina (00:30 UTC del día siguiente) 'mañana' sigue siendo el día correcto", async () => {
  await recordatorioService.ejecutar(new Date("2026-12-21T00:30:00Z")); // 21:30 ART del 20/12
  assert.deepEqual(rangosPedidos[0], ["2026-12-21T00:00:00.000Z", "2026-12-22T00:00:00.000Z"]);
});

test("pago pendiente: viajes en 2 o 3 días, sin pagar y reservados hace más de una hora", async () => {
  const ahora = new Date("2026-12-20T15:00:00Z");
  reservasPorDia["2026-12-22"] = [
    { id: 10, usuarios_id: 50, createdAt: HACE_UN_DIA, Viaje: VIAJE("2026-12-22"), Pagos: [], Ventas: [] },
    { id: 11, usuarios_id: 51, createdAt: HACE_UN_DIA, Viaje: VIAJE("2026-12-22"), Pagos: [{ estado: "aprobado" }], Ventas: [] },
    { id: 12, usuarios_id: 52, createdAt: new Date(ahora.getTime() - 10 * 60000), Viaje: VIAJE("2026-12-22"), Pagos: [], Ventas: [] },
  ];
  reservasPorDia["2026-12-23"] = [{ id: 13, usuarios_id: 53, createdAt: HACE_UN_DIA, Viaje: VIAJE("2026-12-23"), Pagos: [{ estado: "pendiente" }], Ventas: [] }];
  reservasPorDia["2026-12-24"] = [{ id: 14, usuarios_id: 54, createdAt: HACE_UN_DIA, Viaje: VIAJE("2026-12-24"), Pagos: [], Ventas: [] }];

  const r = await recordatorioService.ejecutar(ahora);
  assert.equal(r.pagoPendiente, 2);
  assert.deepEqual(enviados.map((e) => [e.tipo, e.reservaId]), [["pago_pendiente", 10], ["pago_pendiente", 13]]);
  assert.equal(enviados[0].titulo, "Recordá abonar tu pasaje");
});

test("un aviso ya enviado no se cuenta otra vez (notificar devuelve null)", async () => {
  reservasPorDia["2026-12-21"] = [{ id: 1, usuarios_id: 50, Viaje: VIAJE("2026-12-21"), Pagos: [], Ventas: [] }];
  notificacionService.notificar = async () => null;
  const r = await recordatorioService.ejecutar(new Date("2026-12-20T15:00:00Z"));
  assert.equal(r.viajeManana, 0);
});

/* ---------------------------- Endpoint del cron ---------------------------- */

test("POST /internal/recordatorios: sin CRON_SECRET no existe; con secreto incorrecto 401; correcto 200", async () => {
  const original = process.env.CRON_SECRET;
  const ejecutarOriginal = recordatorioService.ejecutar;
  recordatorioService.ejecutar = async () => ({ ejecutado: true, viajeManana: 0, pagoPendiente: 0 });
  try {
    delete process.env.CRON_SECRET;
    assert.equal((await api.request("POST", "/internal/recordatorios", { token: SECRETO })).status, 404);

    process.env.CRON_SECRET = "corto";
    assert.equal((await api.request("POST", "/internal/recordatorios", { token: "corto" })).status, 404);

    process.env.CRON_SECRET = SECRETO;
    assert.equal((await api.request("POST", "/internal/recordatorios")).status, 401);
    assert.equal((await api.request("POST", "/internal/recordatorios", { token: "x".repeat(40) })).status, 401);

    const ok = await api.request("POST", "/internal/recordatorios", { token: SECRETO });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.data.ejecutado, true);
  } finally {
    process.env.CRON_SECRET = original;
    if (original === undefined) delete process.env.CRON_SECRET;
    recordatorioService.ejecutar = ejecutarOriginal;
  }
});
