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

  /** Reservas de viajes ya realizados de la empresa que nunca se pagaron. */
  async getReservasSinVenta(empresaId) {
    const hoy = new Date().toISOString().split("T")[0];
    const reservas = await Reserva.findAll({
      where: { eliminado: "no" },
      include: [
        { model: Usuario, attributes: ["id", "nombre", "apellido", "email", "telefono"] },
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
