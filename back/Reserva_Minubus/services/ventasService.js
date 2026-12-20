const { findMaybePaginated, mapResult } = require("../utils/pagination");
const { Ventas, DetalleVenta, Reserva, Viajes, Pasajeros, MedioTransporte, Empresa, Pago, sequelize } = require("../models");
const { NotFoundError, ConflictError } = require("../utils/AppError");

const round2 = (n) => Math.round(n * 100) / 100;

class VentasService {
  async getAll(pagination = null) {
    return await findMaybePaginated(Ventas, {
      where: { eliminado: "no" },
      include: [DetalleVenta],
      order: [["id", "DESC"]],
    }, pagination);
  }

  async getById(id) {
    return await Ventas.findOne({
      where: { id, eliminado: "no" },
      include: [DetalleVenta]
    });
  }

  /**
   * Registra el cobro en mostrador de una reserva. Todo lo calcula el servidor:
   * pasajes = pasajeros activos, subtotal = precio del viaje × pasajes, fecha/hora = ahora.
   * Una reserva se cobra una sola vez (ni dos ventas, ni venta si ya se pagó por Mercado Pago).
   */
  async create({ reserva_id, formaPago, descuento = 0, usuario_id = null }) {
    return sequelize.transaction(async (t) => {
      const reserva = await Reserva.findOne({
        where: { id: reserva_id, eliminado: "no" },
        lock: t.LOCK.UPDATE,
        transaction: t,
      });
      if (!reserva) throw new NotFoundError("Reserva");

      const [ventaPrevia, pagoAprobado, viaje, pasajes] = await Promise.all([
        Ventas.findOne({ where: { reserva_id }, attributes: ["id"], transaction: t }),
        Pago.findOne({ where: { reserva_id, estado: "aprobado", eliminado: "no" }, attributes: ["id"], transaction: t }),
        Viajes.findByPk(reserva.viajes_id, { attributes: ["id", "precio"], transaction: t }),
        Pasajeros.count({ where: { reserva_id, eliminado: "no" }, transaction: t }),
      ]);
      if (ventaPrevia) throw new ConflictError("La reserva ya tiene una venta registrada", "VENTA_YA_REGISTRADA");
      if (pagoAprobado) throw new ConflictError("La reserva ya fue pagada con Mercado Pago", "PAGO_YA_APROBADO");
      if (!viaje) throw new NotFoundError("Viaje");
      if (pasajes === 0) throw new ConflictError("La reserva no tiene pasajeros activos", "RESERVA_SIN_PASAJEROS");

      const ahora = new Date();
      const venta = await Ventas.create(
        { reserva_id, usuario_id, totalVentas: pasajes, fecha: ahora, hora: ahora.toISOString().slice(11, 19) },
        { transaction: t }
      );
      const subTotal = round2(Number(viaje.precio) * pasajes);
      const desc = round2(Math.max(0, Math.min(Number(descuento) || 0, subTotal)));
      await DetalleVenta.create(
        { formaPago, subTotal, descuento: desc, precioFinal: round2(subTotal - desc), ventas_id: venta.id },
        { transaction: t }
      );
      return Ventas.findByPk(venta.id, { include: [DetalleVenta], transaction: t });
    });
  }





  async getVentaDetalleGeneral(reservaId) {
    const venta = await Ventas.findOne({
      where: { reserva_id: reservaId },
      include: [
        {
          model: DetalleVenta
        },
        {
          model: Reserva,
          include: [
            {
              model: Viajes,
              include: [
                {
                  model: MedioTransporte,
                  include: [Empresa]
                }
              ]
            },
            {
              model: Pasajeros,
              where: { eliminado: "no" }
            }
          ]
        }
      ]
    });
    return venta;
  }


}

module.exports = new VentasService();
