const { findMaybePaginated, mapResult } = require("../utils/pagination");
const { MedioTransporte, Viajes, Pasajeros, Reserva, sequelize } = require("../models");
const { Op } = require("sequelize");

class MedioTransporteService {
  async getAll(pagination = null) {
    const list = await findMaybePaginated(MedioTransporte, {
      where: { eliminado: "no" },
      attributes: { exclude: ["eliminado"] },
      order: [["id", "ASC"]],
    }, pagination);
    return mapResult(list, v => v.get({ plain: true }));
  }

  async getById(id) {
    const item = await MedioTransporte.findOne({
      where: { id, eliminado: "no" },
      attributes: { exclude: ["eliminado"] }
    });
    return item ? item.get({ plain: true }) : null;
  }

  async getByEmpresa(empresaId, pagination = null) {
    const list = await findMaybePaginated(MedioTransporte, {
      where: { empresa_id: empresaId, eliminado: "no" },
      attributes: { exclude: ["eliminado"] },
      order: [["id", "ASC"]],
    }, pagination);
    return mapResult(list, v => v.get({ plain: true }));
  }

  async create(data) {
    return await MedioTransporte.create(data, {
      fields: ["nombre", "patente", "marca", "cantLugares", "empresa_id"],
    });
  }

  async update(id, data) {
    const hoy = new Date().toISOString().split("T")[0];
    const nuevaCapacidad = data.cantLugares !== undefined ? Number(data.cantLugares) : undefined;

    return await sequelize.transaction(async (t) => {
      const transporte = await MedioTransporte.findOne({
        where: { id, eliminado: "no" },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!transporte) return false;

      // Al cambiar la capacidad, los lugares libres de cada viaje futuro se recalculan
      // a partir de los pasajeros activos: nunca se "regalan" asientos ya vendidos.
      let ajustes = [];
      if (nuevaCapacidad !== undefined && nuevaCapacidad !== transporte.cantLugares) {
        const viajesFuturos = await Viajes.findAll({
          where: { medioTransporte_id: id, eliminado: "no", fechaViaje: { [Op.gte]: hoy } },
          transaction: t,
          lock: t.LOCK.UPDATE,
        });

        for (const viaje of viajesFuturos) {
          const pasajeros = await Pasajeros.findAll({
            attributes: ["numeroAsiento"],
            where: { eliminado: "no" },
            include: [{ model: Reserva, where: { viajes_id: viaje.id, eliminado: "no" }, attributes: [] }],
            raw: true,
            transaction: t,
          });
          const ocupados = pasajeros.length;
          const asientoMax = pasajeros.reduce((m, p) => Math.max(m, Number(p.numeroAsiento) || 0), 0);
          if (nuevaCapacidad < ocupados || nuevaCapacidad < asientoMax) {
            const error = new Error("CAPACITY_BELOW_OCCUPIED");
            error.details = { viajeId: viaje.id, ocupados, asientoMax };
            throw error;
          }
          ajustes.push({ viaje, libres: nuevaCapacidad - ocupados });
        }
      }

      // empresa_id y eliminado no se pueden cambiar por esta vía.
      await transporte.update(data, {
        fields: ["nombre", "patente", "marca", "cantLugares"],
        transaction: t,
      });

      for (const { viaje, libres } of ajustes) {
        await viaje.update({ cantPasajeros: libres }, { transaction: t });
      }
      return true;
    });
  }

  async delete(id) {
    const viajesAsociados = await Viajes.findOne({
      where: { medioTransporte_id: id, eliminado: "no" }
    });

    if (viajesAsociados) {
      throw new Error("CANNOT_DELETE_WITH_TRIPS");
    }

    const [rowsUpdated] = await MedioTransporte.update(
      { eliminado: "si" },
      { where: { id } }
    );
    return rowsUpdated > 0;
  }

  async getTrips(id) {
    return await Viajes.findAll({
      where: { medioTransporte_id: id },
      attributes: ["origenLocalidad", "destinoLocalidad", "fechaViaje", "horarioSalida", "medioTransporte_id", "cantPasajeros"]
    });
  }

  async checkNoReservations(id) {
    const ahora = new Date();
    const hoyString = ahora.toISOString().split("T")[0];

    const viajes = await Viajes.findAll({
      where: {
        medioTransporte_id: id,
        fechaViaje: { [Op.gte]: hoyString }
      },
      include: { model: MedioTransporte, attributes: ["cantLugares"] }
    });

    const viajesFuturos = viajes.filter((viaje) => {
      const [h, m, s] = viaje.horarioSalida.split(":").map(Number);
      const fechaHora = new Date(viaje.fechaViaje);
      fechaHora.setHours(h, m, s || 0, 0);
      return fechaHora >= ahora;
    });

    if (viajesFuturos.length === 0) return true;

    return viajesFuturos.every(v => v.cantPasajeros === v.MedioTransporte.cantLugares);
  }
}

module.exports = new MedioTransporteService();
