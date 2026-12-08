/**
 * Reportes por empresa.
 *
 * Fuente de verdad: los PAGOS APROBADOS (tabla Pagos). Es donde se registra lo
 * efectivamente cobrado (con su comisión y neto para la empresa). La tabla Ventas
 * es legado de la app vieja y no se completa en el flujo actual de pago.
 */
const { Reserva, Usuario, Viajes, Pago, MedioTransporte, Pasajeros } = require("../models");
const { Op } = require("sequelize");

const round2 = (n) => Math.round(n * 100) / 100;

const VIAJE_ATTRS = ["id", "origenLocalidad", "destinoLocalidad", "fechaViaje", "horarioSalida", "precio", "cantPasajeros"];
const delaEmpresa = (empresaId) => ({
  model: MedioTransporte,
  attributes: ["id", "nombre", "patente"],
  required: true,
  where: { empresa_id: empresaId },
});

const pagosAprobadosDeEmpresa = (empresaId, include = []) =>
  Pago.findAll({
    where: { empresa_id: empresaId, estado: "aprobado", eliminado: "no" },
    include,
  });

class ReportesService {
  /** Clientes ordenados por cantidad de reservas pagadas en la empresa. */
  async getTopClientes(empresaId) {
    const pagos = await pagosAprobadosDeEmpresa(empresaId, [
      {
        model: Reserva,
        attributes: ["id", "usuarios_id"],
        where: { eliminado: "no" },
        include: [{ model: Usuario, attributes: ["id", "nombre", "apellido", "email", "usuario"] }],
      },
    ]);

    const porCliente = new Map();
    const reservasContadas = new Set();
    for (const pago of pagos) {
      const reserva = pago.Reserva;
      if (!reserva?.Usuario || reservasContadas.has(reserva.id)) continue;
      reservasContadas.add(reserva.id);
      const actual = porCliente.get(reserva.usuarios_id) || {
        usuario: reserva.Usuario.get({ plain: true }),
        cantidadReservas: 0,
        totalGastado: 0,
      };
      actual.cantidadReservas += 1;
      actual.totalGastado = round2(actual.totalGastado + Number(pago.monto));
      porCliente.set(reserva.usuarios_id, actual);
    }

    return [...porCliente.values()].sort((a, b) => b.cantidadReservas - a.cantidadReservas);
  }

  /** Totales cobrados por la empresa. `totalGanancia` es el neto para la empresa. */
  async getGananciaTotal(empresaId) {
    const pagos = await pagosAprobadosDeEmpresa(empresaId);
    const totales = pagos.reduce(
      (acc, p) => ({
        totalRecaudado: acc.totalRecaudado + Number(p.monto),
        totalComision: acc.totalComision + Number(p.monto_comision),
        totalGanancia: acc.totalGanancia + Number(p.monto_empresa),
      }),
      { totalRecaudado: 0, totalComision: 0, totalGanancia: 0 }
    );
    return {
      empresaId: Number(empresaId),
      cantidadPagos: pagos.length,
      totalRecaudado: round2(totales.totalRecaudado),
      totalComision: round2(totales.totalComision),
      totalGanancia: round2(totales.totalGanancia),
    };
  }

  /** Neto cobrado por viaje, del mayor al menor. */
  async getGananciasPorViaje(empresaId) {
    const pagos = await pagosAprobadosDeEmpresa(empresaId, [
      {
        model: Reserva,
        attributes: ["id", "viajes_id"],
        include: [
          {
            model: Viajes,
            attributes: ["id", "origenLocalidad", "destinoLocalidad", "fechaViaje", "horarioSalida", "precio"],
            include: [{ model: MedioTransporte, attributes: ["id", "nombre", "patente"] }],
          },
        ],
      },
    ]);

    const porViaje = new Map();
    for (const pago of pagos) {
      const viaje = pago.Reserva?.Viaje;
      if (!viaje) continue;
      const actual = porViaje.get(viaje.id) || {
        viaje: viaje.get({ plain: true }),
        cantidadPagos: 0,
        totalRecaudado: 0,
        totalGanancia: 0,
      };
      actual.cantidadPagos += 1;
      actual.totalRecaudado = round2(actual.totalRecaudado + Number(pago.monto));
      actual.totalGanancia = round2(actual.totalGanancia + Number(pago.monto_empresa));
      porViaje.set(viaje.id, actual);
    }

    return [...porViaje.values()].sort((a, b) => b.totalGanancia - a.totalGanancia);
  }

  /** Viajes de la empresa ordenados por cantidad de reservas activas (y pasajeros). */
  async getViajesMasReservados(empresaId) {
    const viajes = await Viajes.findAll({
      where: { eliminado: "no" },
      attributes: VIAJE_ATTRS,
      include: [
        delaEmpresa(empresaId),
        {
          model: Reserva,
          required: false,
          where: { eliminado: "no" },
          attributes: ["id"],
          include: [{ model: Pasajeros, required: false, where: { eliminado: "no" }, attributes: ["id"] }],
        },
      ],
    });
    return viajes
      .map((v) => {
        const { Reservas = [], ...viaje } = v.get({ plain: true });
        return {
          ...viaje,
          cantidadReservas: Reservas.length,
          cantidadPasajeros: Reservas.reduce((n, r) => n + (r.Pasajeros?.length || 0), 0),
        };
      })
      .sort((a, b) => b.cantidadReservas - a.cantidadReservas || b.cantidadPasajeros - a.cantidadPasajeros);
  }

  /** Transportes de la empresa, cada uno con sus viajes (más recientes primero). */
  async getViajesPorTransporte(empresaId) {
    return MedioTransporte.findAll({
      where: { empresa_id: empresaId, eliminado: "no" },
      attributes: ["id", "nombre", "patente", "marca", "cantLugares"],
      include: [{ model: Viajes, required: false, where: { eliminado: "no" }, attributes: VIAJE_ATTRS }],
      order: [["nombre", "ASC"], [Viajes, "fechaViaje", "DESC"]],
    });
  }

  /** Pasajeros activos de la empresa con el viaje de su reserva (más recientes primero). */
  async getPasajeros(empresaId) {
    return Pasajeros.findAll({
      where: { eliminado: "no" },
      attributes: ["id", "nombre", "apellido", "dni", "numeroAsiento", "ubicacionOrigen", "ubicacionDestino", "reserva_id"],
      include: [
        {
          model: Reserva,
          required: true,
          where: { eliminado: "no" },
          attributes: ["id", "usuarios_id"],
          include: [{ model: Viajes, required: true, attributes: VIAJE_ATTRS, include: [delaEmpresa(empresaId)] }],
        },
      ],
      order: [[Reserva, Viajes, "fechaViaje", "DESC"], ["apellido", "ASC"]],
    });
  }

  /** Reservas de viajes ya realizados de la empresa que nunca se pagaron. */
  async getReservasSinVenta(empresaId) {
    const hoy = new Date().toISOString().split("T")[0];
    const reservas = await Reserva.findAll({
      where: { eliminado: "no" },
      include: [
        { model: Usuario, attributes: ["id", "nombre", "apellido", "email", "telefono", "usuario"] },
        {
          model: Viajes,
          required: true,
          where: { fechaViaje: { [Op.lt]: hoy } },
          attributes: ["id", "origenLocalidad", "destinoLocalidad", "fechaViaje", "horarioSalida"],
          include: [{ model: MedioTransporte, attributes: [], required: true, where: { empresa_id: empresaId } }],
        },
        { model: Pago, required: false, where: { estado: "aprobado", eliminado: "no" }, attributes: ["id"] },
        { model: Pasajeros, required: false, where: { eliminado: "no" } },
      ],
      order: [[Viajes, "fechaViaje", "DESC"]],
    });
    return reservas.filter((r) => !r.Pagos || r.Pagos.length === 0);
  }
}

module.exports = new ReportesService();
