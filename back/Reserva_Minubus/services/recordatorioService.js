/**
 * Recordatorios automáticos (los dispara un cron cada hora, ver POST /internal/recordatorios).
 *
 *  - viaje_manana:   el día anterior al viaje. Si la reserva no está paga, lo dice.
 *  - pago_pendiente: reservas sin pagar para viajes de dentro de 2 o 3 días.
 *                    (Para mañana no se manda aparte: va dentro de viaje_manana.)
 *
 * Cada aviso se manda una sola vez por reserva (índice único en Notificaciones), así que
 * correrlo varias veces, o dos a la vez, no repite nada. Solo se envía de 9 a 21 h de
 * Argentina, para no despertar a nadie.
 */
const { Op } = require("sequelize");
const { Reserva, Viajes, Pasajeros, Pago, Ventas } = require("../models");
const notificacionService = require("./notificacionService");
const appLogger = require("../utils/logger");

const ZONA = "America/Argentina/Buenos_Aires";
const HORA_DESDE = 9;
const HORA_HASTA = 21; // inclusive: la última tanda sale entre 21:00 y 21:59
const DIA_MS = 24 * 60 * 60 * 1000;

const TIPOS = Object.freeze({
  VIAJE_MANANA: "viaje_manana",
  PAGO_PENDIENTE: "pago_pendiente",
});

/** Fecha (AAAA-MM-DD) y hora de Argentina para un instante. */
const ahoraEnArgentina = (ahora = new Date()) => {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(ahora);
  const p = (t) => partes.find((x) => x.type === t)?.value;
  return { fecha: `${p("year")}-${p("month")}-${p("day")}`, hora: Number(p("hour")) };
};

/** Día AAAA-MM-DD + n días → rango UTC [inicio, fin) (las fechas de viaje se guardan sin hora). */
const rangoDelDia = (fecha, masDias = 0) => {
  const inicio = new Date(Date.parse(`${fecha}T00:00:00Z`) + masDias * DIA_MS);
  return { inicio, fin: new Date(inicio.getTime() + DIA_MS) };
};

const estaPaga = (r) => (r.Pagos || []).some((p) => p.estado === "aprobado") || (r.Ventas || []).length > 0;

const asientos = (r) => {
  const nums = (r.Pasajeros || []).map((p) => p.numeroAsiento).filter(Boolean).sort((a, b) => a - b);
  if (nums.length === 0) return "";
  return nums.length === 1 ? `Asiento ${nums[0]}` : `Asientos ${nums.slice(0, -1).join(", ")} y ${nums[nums.length - 1]}`;
};

class RecordatorioService {
  constructor() {
    this.TIPOS = TIPOS;
  }

  /** Reservas activas para viajes activos entre `desde` y `hasta` (rango UTC). */
  async reservasDeViajesEntre(desde, hasta) {
    return Reserva.findAll({
      where: { eliminado: "no" },
      attributes: ["id", "usuarios_id", "createdAt"],
      include: [
        {
          model: Viajes,
          required: true,
          where: { eliminado: "no", fechaViaje: { [Op.gte]: desde, [Op.lt]: hasta } },
          attributes: ["id", "origenLocalidad", "destinoLocalidad", "fechaViaje", "horarioSalida"],
        },
        { model: Pasajeros, required: false, where: { eliminado: "no" }, attributes: ["numeroAsiento"] },
        { model: Pago, required: false, where: { eliminado: "no" }, attributes: ["estado"] },
        { model: Ventas, required: false, attributes: ["id"] },
      ],
    });
  }

  /**
   * Revisa y manda los recordatorios que correspondan ahora.
   * @returns {{ ejecutado: boolean, motivo?: string, viajeManana: number, pagoPendiente: number }}
   */
  async ejecutar(ahora = new Date()) {
    const { fecha, hora } = ahoraEnArgentina(ahora);
    const resultado = { ejecutado: false, viajeManana: 0, pagoPendiente: 0 };
    if (hora < HORA_DESDE || hora > HORA_HASTA) {
      return { ...resultado, motivo: "fuera_de_horario" };
    }
    resultado.ejecutado = true;
    const { resumenViaje } = notificacionService._internos;

    // Mañana viajás (con aviso de pago si falta).
    const manana = rangoDelDia(fecha, 1);
    for (const r of await this.reservasDeViajesEntre(manana.inicio, manana.fin)) {
      if (!r.usuarios_id) continue;
      const detalle = [resumenViaje(r.Viaje), asientos(r), estaPaga(r) ? "" : "Falta abonar el pasaje"]
        .filter(Boolean)
        .join(" · ");
      const n = await notificacionService.notificar(r.usuarios_id, {
        tipo: TIPOS.VIAJE_MANANA,
        titulo: "Mañana viajás",
        mensaje: detalle,
        reservaId: r.id,
      });
      if (n) resultado.viajeManana += 1;
    }

    // Pago pendiente para viajes de dentro de 2 o 3 días.
    const desde = rangoDelDia(fecha, 2).inicio;
    const hasta = rangoDelDia(fecha, 3).fin;
    const unaHora = ahora.getTime() - 60 * 60 * 1000;
    for (const r of await this.reservasDeViajesEntre(desde, hasta)) {
      if (!r.usuarios_id || estaPaga(r)) continue;
      // Recién reservada: se le da tiempo a pagar antes de recordárselo.
      if (r.createdAt && new Date(r.createdAt).getTime() > unaHora) continue;
      const n = await notificacionService.notificar(r.usuarios_id, {
        tipo: TIPOS.PAGO_PENDIENTE,
        titulo: "Recordá abonar tu pasaje",
        mensaje: `${resumenViaje(r.Viaje)} · Podés pagarlo desde la app`,
        reservaId: r.id,
      });
      if (n) resultado.pagoPendiente += 1;
    }

    appLogger.info("recordatorios_enviados", { fecha, hora, ...resultado });
    return resultado;
  }
}

const service = new RecordatorioService();
service._internos = { ahoraEnArgentina, rangoDelDia, asientos, estaPaga };
module.exports = service;
