const { findMaybePaginated, mapResult } = require("../utils/pagination");
const { Reserva, Pasajeros, Viajes, MedioTransporte, Pago, Ventas, DetalleVenta, Usuario, Empresa, sequelize } = require("../models");
const { Op } = require("sequelize");
const { NoAvailabilityError, ValidationError, NotFoundError, SeatAlreadyTakenError, PasajeroYaEnViajeError } = require("../utils/AppError");
const emailService = require("./emailService");
const notificacionService = require("./notificacionService");

// Par lat/lng válido o null (las dos o ninguna).
const parCoordenadas = (lat, lng) => {
  const a = lat === null || lat === undefined || lat === "" ? NaN : Number(lat);
  const b = lng === null || lng === undefined || lng === "" ? NaN : Number(lng);
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : [null, null];
};
const coordenadasDe = (p) => {
  const [origenLat, origenLng] = parCoordenadas(p.origenLat, p.origenLng);
  const [destinoLat, destinoLng] = parCoordenadas(p.destinoLat, p.destinoLng);
  return { origenLat, origenLng, destinoLat, destinoLng };
};

// Lo que necesita un listado de reservas para mostrarse: viaje (con unidad y empresa),
// cliente, pasajeros activos y si está paga.
const includeListadoReservas = () => [
  {
    model: Viajes,
    attributes: ["id", "origenLocalidad", "destinoLocalidad", "fechaViaje", "horarioSalida", "precio", "medioTransporte_id"],
    include: [{
      model: MedioTransporte,
      attributes: ["id", "nombre", "patente", "marca", "cantLugares", "empresa_id"],
      include: [{ model: Empresa, attributes: ["id", "nombre"] }]
    }]
  },
  { model: Pasajeros, where: { eliminado: "no" }, required: false },
  { model: Usuario, attributes: ["id", "nombre", "apellido", "email", "telefono", "dni"], required: false },
  { model: Pago, attributes: ["id", "estado", "monto"], where: { eliminado: "no" }, required: false },
  { model: Ventas, attributes: ["id"], required: false }
];

const conEstadoDePago = (reserva) => {
  const { Pagos = [], Ventas: ventas = [], ...json } = reserva.get({ plain: true });
  const empresa = json.Viaje?.MedioTransporte?.Empresa || null;
  return {
    ...json,
    empresa,
    pagado: Pagos.some((p) => p.estado === "aprobado") || ventas.length > 0,
  };
};

class ReservaService {
  /**
   * Devuelve los números de asiento ya ocupados en un viaje.
   */
  async getNumerosAsientoOcupados(viajes_id, transaction = null) {
    const pasajeros = await Pasajeros.findAll({
      attributes: ["numeroAsiento"],
      where: { eliminado: "no", numeroAsiento: { [Op.not]: null } },
      include: [
        {
          model: Reserva,
          where: { viajes_id, eliminado: "no" },
          attributes: []
        }
      ],
      raw: true,
      transaction
    });
    return pasajeros.map(p => p.numeroAsiento).sort((a, b) => a - b);
  }

  /** Listado para el admin. Con `empresaId` devuelve solo las de esa empresa. */
  async getAll(pagination = null, { empresaId = null } = {}) {
    if (empresaId) return this.getReservasByEmpresa(empresaId, pagination);
    const result = await findMaybePaginated(Reserva, {
      where: { eliminado: "no" },
      include: includeListadoReservas(),
      order: [["fechaReserva", "DESC"]],
    }, pagination);
    return mapResult(result, conEstadoDePago);
  }

  async getById(id) {
    return await Reserva.findOne({
      where: { id, eliminado: "no" },
      include: [Pasajeros]
    });
  }

  async getByUsuario(usuarioId, pagination = null) {
    const result = await findMaybePaginated(Reserva, {
      where: { usuarios_id: usuarioId, eliminado: "no" },
      order: [["fechaReserva", "DESC"]],
      attributes: ["id", "fechaReserva", "usuarios_id", "viajes_id"],
      include: [
        {
          model: Pasajeros,
          where: { eliminado: "no" },
          required: false,
        },
        {
          model: Pago,
          where: { eliminado: "no" },
          required: false,
        },
        // Cobro en mostrador: también deja la reserva pagada.
        { model: Ventas, required: false, attributes: ["id"] },
      ]
    }, pagination);
    const reservas = Array.isArray(result) ? result : result.rows;

    const viajesIds = reservas.map((r) => r.viajes_id);
    if (viajesIds.length === 0) return Array.isArray(result) ? [] : { rows: [], count: result.count };

    const viajes = await Viajes.findAll({
      where: { id: viajesIds },
      attributes: ["id", "origenLocalidad", "destinoLocalidad", "horarioSalida", "fechaViaje", "precio", "usuarioEmpresa_id", "medioTransporte_id"],
    });

    return mapResult(result, (reserva) => {
      const viajeInfo = viajes.find((v) => v.id === reserva.viajes_id);
      const ultimoPago = this.getUltimoPago(reserva.Pagos);
      const pagoOnline = (reserva.Pagos || []).some((p) => p.estado === "aprobado");
      const pagoMostrador = (reserva.Ventas || []).length > 0;
      const pagada = pagoOnline || pagoMostrador;
      return {
        id: reserva.id,
        fechaReserva: reserva.fechaReserva,
        usuarios_id: reserva.usuarios_id,
        viajes_id: reserva.viajes_id,
        viaje: viajeInfo,
        Viaje: viajeInfo,
        Pasajeros: reserva.Pasajeros || [],
        pasajeros: reserva.Pasajeros || [],
        Pagos: reserva.Pagos || [],
        pagos: reserva.Pagos || [],
        estadoPago: pagada ? "aprobado" : ultimoPago?.estado || "pendiente",
        estado: pagada ? "Pagada" : "Pendiente de pago",
        medioPago: pagoOnline ? "online" : pagoMostrador ? "mostrador" : null,
      };
    });
  }

  /**
   * Comprobante de una reserva pagada, online (Mercado Pago) o en mostrador.
   * null si la reserva no existe o todavía no está pagada.
   */
  async getComprobante(reservaId) {
    const reserva = await Reserva.findOne({
      where: { id: reservaId, eliminado: "no" },
      include: [
        { model: Pasajeros, required: false, where: { eliminado: "no" } },
        { model: Pago, required: false, where: { estado: "aprobado", eliminado: "no" } },
        { model: Ventas, required: false, include: [{ model: DetalleVenta, required: false }] },
        { model: Usuario, attributes: ["nombre", "apellido", "email"] },
        {
          model: Viajes,
          attributes: ["origenLocalidad", "destinoLocalidad", "fechaViaje", "horarioSalida", "precio"],
          include: [
            {
              model: MedioTransporte,
              attributes: ["id"],
              include: [{ model: Empresa, attributes: ["nombre", "cuit", "direccion", "telefono", "email"] }],
            },
          ],
        },
      ],
    });
    if (!reserva) return null;

    const pago = this.getUltimoPago(reserva.Pagos);
    const venta = (reserva.Ventas || [])[0];
    if (!pago && !venta) return null;

    const detalle = venta?.DetalleVenta?.[0];
    const viaje = reserva.Viaje || {};
    const empresa = viaje.MedioTransporte?.Empresa;
    const cliente = reserva.Usuario;
    const pasajeros = (reserva.Pasajeros || []).map((p) => ({
      nombre: p.nombre,
      apellido: p.apellido,
      dni: p.dni,
      numeroAsiento: p.numeroAsiento,
      ubicacionOrigen: p.ubicacionOrigen,
      ubicacionDestino: p.ubicacionDestino,
    }));
    const precio = Number(viaje.precio) || 0;
    const total = detalle ? Number(detalle.precioFinal) : Number(pago.monto);
    const subTotal = detalle ? Number(detalle.subTotal) : total;

    return {
      reservaId: reserva.id,
      medioPago: pago ? "online" : "mostrador",
      formaPago: pago ? "Mercado Pago" : detalle?.formaPago || "Mostrador",
      fechaPago: pago ? pago.fechaActualizacion || pago.fechaCreacion : venta.fecha,
      operacion: pago?.mp_payment_id || null,
      precio,
      subTotal,
      descuento: detalle ? Number(detalle.descuento) || 0 : 0,
      total,
      viaje: {
        origenLocalidad: viaje.origenLocalidad,
        destinoLocalidad: viaje.destinoLocalidad,
        fechaViaje: viaje.fechaViaje,
        horarioSalida: viaje.horarioSalida,
      },
      empresa: empresa
        ? { nombre: empresa.nombre, cuit: empresa.cuit, direccion: empresa.direccion, telefono: empresa.telefono, email: empresa.email }
        : null,
      cliente: cliente ? { nombre: [cliente.nombre, cliente.apellido].filter(Boolean).join(" "), email: cliente.email } : null,
      pasajeros,
    };
  }

  getUltimoPago(pagos) {
    if (!pagos || pagos.length === 0) return null;
    return pagos.sort((a, b) => new Date(b.fechaCreacion) - new Date(a.fechaCreacion))[0];
  }

  async getFullReservationDetails(reservaId) {
    return await Reserva.findOne({
      where: { id: reservaId },
      include: [
        { model: Usuario, attributes: ["id", "nombre", "apellido", "email", "telefono", "dni"] },
        {
          model: Viajes,
          include: [
            {
              model: MedioTransporte,
              include: [{ model: Empresa, attributes: ["id", "nombre", "email"] }]
            }
          ]
        },
        { model: Pasajeros }
      ]
    });
  }

  /**
   * Envía confirmaciones por email y el aviso push de forma no bloqueante.
   */
  notifyReservationCreated(reservaId) {
    (async () => {
      try {
        const full = await this.getFullReservationDetails(reservaId);
        if (!full) return;
        const usuario = full.Usuario;
        const viaje = full.Viaje;
        const pasajeros = full.Pasajeros || [];
        const empresa = viaje?.MedioTransporte?.Empresa;

        emailService.sendReservationConfirmation({ reserva: full, usuario, viaje, pasajeros });
        emailService.sendNewReservationNotificationToCompany({ reserva: full, usuario, viaje, pasajeros, empresa });
        await notificacionService.reservaCreada(full);
      } catch (error) {
        // Los emails son fire-and-forget; no deben afectar la respuesta principal.
        console.error("Error enviando notificaciones de reserva:", error.message);
      }
    })();
  }

  /**
   * Envía confirmación de cancelación por email de forma no bloqueante.
   */
  notifyReservationCancelled(reservaId, usuario, viaje, pasajeros) {
    (async () => {
      try {
        let user = usuario;
        let trip = viaje;
        let passengers = pasajeros;

        if (!user || !trip || !passengers) {
          const full = await this.getFullReservationDetails(reservaId);
          if (!full) return;
          user = full.Usuario;
          trip = full.Viaje;
          passengers = full.Pasajeros || [];
        }

        emailService.sendCancellationConfirmation({ reserva: { id: reservaId }, usuario: user, viaje: trip, pasajeros: passengers });
      } catch (error) {
        console.error("Error enviando notificación de cancelación:", error.message);
      }
    })();
  }

  /**
   * Una misma persona (DNI) no puede tener dos lugares en el mismo viaje, aunque
   * sea en reservas distintas. Lanza PasajeroYaEnViajeError con los DNI repetidos.
   * Los DNI 0 (reservas sin pasajero especificado o datos anonimizados) no cuentan.
   */
  async verificarPasajerosNoRepetidos(viajesId, dnis, { excluirPasajeroId = null, transaction = null } = {}) {
    const buscados = [...new Set(dnis.map((d) => parseInt(d, 10)).filter((d) => d > 0))];
    if (buscados.length === 0) return;
    const where = { dni: { [Op.in]: buscados }, eliminado: "no" };
    if (excluirPasajeroId) where.id = { [Op.ne]: Number(excluirPasajeroId) };
    const yaViajan = await Pasajeros.findAll({
      attributes: ["dni"],
      where,
      include: [{ model: Reserva, attributes: [], where: { viajes_id: Number(viajesId), eliminado: "no" } }],
      raw: true,
      transaction,
    });
    const repetidos = [...new Set(yaViajan.map((p) => Number(p.dni)))].filter((d) => buscados.includes(d));
    if (repetidos.length > 0) {
      throw new PasajeroYaEnViajeError(repetidos.sort((a, b) => a - b));
    }
  }

  /**
   * Creación atómica de reserva con transacción, control de concurrencia e idempotencia.
   */
  async create(reservaData, pasajerosData = []) {
    const { viajes_id, idempotencyKey } = reservaData;
    const listaPasajeros = (pasajerosData && pasajerosData.length > 0)
      ? pasajerosData
      : (reservaData.personas && reservaData.personas.length > 0 ? reservaData.personas : []);
    const cantPasajerosSolicitados = listaPasajeros.length > 0 ? listaPasajeros.length : 1;

    // Transacción gestionada por Sequelize
    const nuevaReserva = await sequelize.transaction(async (t) => {
      // Idempotencia: si ya existe una reserva con la misma clave, devolverla
      if (idempotencyKey) {
        const existente = await Reserva.findOne({
          where: { idempotencyKey, eliminado: "no" },
          include: [Pasajeros],
          transaction: t,
          lock: t.LOCK.UPDATE,
        });
        if (existente) return existente;
      }

      // Bloqueo de fila para evitar race conditions (FOR UPDATE)
      // Separamos las queries porque PostgreSQL no permite FOR UPDATE en el lado nullable de un LEFT JOIN
      const viaje = await Viajes.findOne({
        where: { id: viajes_id, eliminado: "no" },
        lock: t.LOCK.UPDATE,
        transaction: t,
      });

      if (!viaje) {
        throw new NotFoundError('Viaje');
      }

      // Obtener el medio de transporte por separado
      const medioTransporte = await MedioTransporte.findOne({
        where: { id: viaje.medioTransporte_id },
        lock: t.LOCK.UPDATE,
        transaction: t,
      });

      if (!viaje || viaje.cantPasajeros < cantPasajerosSolicitados) {
        throw new NoAvailabilityError('No hay suficientes asientos disponibles');
      }

      // Nadie puede estar dos veces en el mismo viaje (el lock del viaje evita carreras).
      await this.verificarPasajerosNoRepetidos(viajes_id, listaPasajeros.map((p) => p.dni), { transaction: t });

      // 1. Crear reserva
      const datosParaCrear = {
        usuarios_id: parseInt(reservaData.usuarios_id, 10),
        viajes_id: parseInt(reservaData.viajes_id, 10),
        fechaReserva: reservaData.fechaReserva || new Date(),
        eliminado: "no",
      };
      if (idempotencyKey) {
        datosParaCrear.idempotencyKey = idempotencyKey;
      }
      const nuevaReserva = await Reserva.create(datosParaCrear, { transaction: t });
      nuevaReserva._creadaEnEstaTransaccion = true;

      // 2. Determinar y validar números de asiento de forma atómica
      const totalLugares = medioTransporte?.cantLugares;
      if (!totalLugares) {
        throw new ValidationError('Viaje inválido o sin medio de transporte asignado');
      }

      // Obtener asientos actualmente ocupados dentro de la transacción protegida por el lock
      const ocupados = await this.getNumerosAsientoOcupados(viajes_id, t);

      // Extraer números de asientos solicitados explícitamente por el usuario
      const asientosSolicitados = listaPasajeros
        .map(p => Number(p.numeroAsiento ?? p.seatNumber))
        .filter(n => !isNaN(n) && n > 0);

      const todosTienenAsiento = listaPasajeros.length > 0 && asientosSolicitados.length === listaPasajeros.length;

      let asientosAsignados = [];

      if (todosTienenAsiento) {
        // A. Validar que los asientos estén en el rango físico del vehículo
        const fueraDeRango = asientosSolicitados.filter(n => n < 1 || n > totalLugares);
        if (fueraDeRango.length > 0) {
          throw new ValidationError(`El asiento #${fueraDeRango.join(', #')} no existe en este vehículo (capacidad: ${totalLugares}).`);
        }

        // B. Control de Concurrencia Atómico: Verificar si algún asiento ya fue ocupado
        const enConflicto = asientosSolicitados.filter(n => ocupados.includes(n));
        if (enConflicto.length > 0) {
          const mensaje = enConflicto.length === 1
            ? `El asiento #${enConflicto[0]} acaba de ser reservado por otro usuario. Por favor seleccioná otro lugar disponible.`
            : `Los asientos #${enConflicto.join(', #')} acaban de ser reservados por otro usuario. Por favor seleccioná otros lugares disponibles.`;
          throw new SeatAlreadyTakenError(mensaje, enConflicto);
        }

        asientosAsignados = asientosSolicitados;
      } else {
        // C. Fallback: Si no enviaron asientos específicos, asignar los primeros libres
        const libres = [];
        for (let i = 1; i <= totalLugares && libres.length < cantPasajerosSolicitados; i++) {
          if (!ocupados.includes(i)) libres.push(i);
        }

        if (libres.length < cantPasajerosSolicitados) {
          throw new NoAvailabilityError('No hay suficientes asientos disponibles');
        }
        asientosAsignados = libres;
      }

      // 3. Registrar pasajeros asociados con el número de asiento confirmado
      if (listaPasajeros.length > 0) {
        const pasajerosConReserva = listaPasajeros.map((p, index) => ({
          nombre: p.nombre,
          apellido: p.apellido,
          dni: parseInt(p.dni, 10),
          ubicacionOrigen: p.ubicacionOrigen,
          ubicacionDestino: p.ubicacionDestino,
          ...coordenadasDe(p),
          reserva_id: nuevaReserva.id,
          numeroAsiento: asientosAsignados[index],
          eliminado: "no"
        }));
        await Pasajeros.bulkCreate(pasajerosConReserva, { transaction: t });
      } else {
        // Reserva sin pasajeros explícitos: crea un pasajero genérico con asiento
        await Pasajeros.create({
          nombre: "Reserva",
          apellido: "Sin especificar",
          dni: 0,
          ubicacionOrigen: "",
          ubicacionDestino: "",
          reserva_id: nuevaReserva.id,
          numeroAsiento: asientosAsignados[0],
          eliminado: "no"
        }, { transaction: t });
      }

      // 4. Decrementar asientos disponibles de forma segura
      await viaje.decrement("cantPasajeros", {
        by: cantPasajerosSolicitados,
        transaction: t
      });

      return nuevaReserva;
    });

    // Notificaciones fire-and-forget fuera de la transacción (solo si se creó realmente)
    if (nuevaReserva._creadaEnEstaTransaccion) {
      this.notifyReservationCreated(nuevaReserva.id);
    }

    return nuevaReserva;
  }

  /**
   * Actualiza los datos personales de un pasajero. Solo campos explícitos:
   * nunca reserva_id, numeroAsiento ni eliminado.
   */
  async updatePasajero(id, data) {
    const actual = await Pasajeros.findOne({ where: { id, eliminado: "no" } });
    if (!actual) return false;
    const changes = {
      nombre: String(data.nombre).trim(),
      apellido: String(data.apellido).trim(),
      dni: parseInt(data.dni, 10),
      ubicacionOrigen: String(data.ubicacionOrigen).trim(),
      ubicacionDestino: String(data.ubicacionDestino).trim(),
    };
    // Coordenadas: si vienen, se usan; si no vienen y cambió la dirección, las viejas
    // ya no sirven y se borran; si la dirección no cambió, se conservan.
    const nuevas = coordenadasDe(data);
    const trajo = (a, b) => data[a] !== undefined || data[b] !== undefined;
    if (trajo("origenLat", "origenLng")) Object.assign(changes, { origenLat: nuevas.origenLat, origenLng: nuevas.origenLng });
    else if (changes.ubicacionOrigen !== actual.ubicacionOrigen) Object.assign(changes, { origenLat: null, origenLng: null });
    if (trajo("destinoLat", "destinoLng")) Object.assign(changes, { destinoLat: nuevas.destinoLat, destinoLng: nuevas.destinoLng });
    else if (changes.ubicacionDestino !== actual.ubicacionDestino) Object.assign(changes, { destinoLat: null, destinoLng: null });

    // Si cambió el DNI, que no sea el de alguien que ya viaja en ese viaje.
    if (actual.reserva_id && changes.dni !== Number(actual.dni)) {
      const reserva = await Reserva.findOne({ where: { id: actual.reserva_id }, attributes: ["viajes_id"] });
      if (reserva?.viajes_id) {
        await this.verificarPasajerosNoRepetidos(reserva.viajes_id, [changes.dni], { excluirPasajeroId: id });
      }
    }

    const [rowsUpdated] = await Pasajeros.update(changes, {
      where: { id, eliminado: "no" }
    });
    return rowsUpdated > 0;
  }

  /**
   * Cancelación atómica de reserva con reintegro de asientos
   */
  async delete(id) {
    // Obtener datos completos antes del soft delete para el email de cancelación
    const full = await this.getFullReservationDetails(id);

    const result = await sequelize.transaction(async (t) => {
      const reserva = await Reserva.findOne({
        where: { id, eliminado: "no" },
        transaction: t
      });
      if (!reserva) return false;

      // Soft delete con flag y deleted_at
      await Reserva.update(
        { eliminado: "si", deleted_at: new Date() },
        { where: { id }, transaction: t }
      );

      // Soft delete de los pasajeros ACTIVOS: solo esos ocupan asiento. Los que se
      // eliminaron antes de a uno ya devolvieron su lugar (deletePasajero).
      const [pasajerosLiberados] = await Pasajeros.update(
        { eliminado: "si", deleted_at: new Date() },
        { where: { reserva_id: id, eliminado: "no" }, transaction: t }
      );

      if (pasajerosLiberados > 0) {
        await Viajes.increment("cantPasajeros", {
          by: pasajerosLiberados,
          where: { id: reserva.viajes_id },
          transaction: t
        });
      }

      return true;
    });

    if (result && full) {
      this.notifyReservationCancelled(
        id,
        full.Usuario,
        full.Viaje,
        full.Pasajeros || []
      );
    }

    return result;
  }

  /**
   * Eliminación atómica de un pasajero específico con reintegro de 1 asiento
   */
  async deletePasajero(id) {
    return await sequelize.transaction(async (t) => {
      const pasajero = await Pasajeros.findOne({
        where: { id, eliminado: "no" },
        transaction: t
      });
      if (!pasajero) return false;

      const reserva = await Reserva.findOne({
        where: { id: pasajero.reserva_id, eliminado: "no" },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      await Pasajeros.update(
        { eliminado: "si", deleted_at: new Date() },
        { where: { id }, transaction: t }
      );

      if (reserva) {
        await Viajes.increment("cantPasajeros", {
          by: 1,
          where: { id: reserva.viajes_id },
          transaction: t
        });
      }

      return true;
    });
  }

  async getPasajerosByReserva(reservaId) {
    return await Pasajeros.findAll({ where: { reserva_id: reservaId, eliminado: "no" } });
  }

  /**
   * Reservas activas de un viaje con sus pasajeros activos. `pagado` indica si la reserva
   * tiene un pago aprobado (Mercado Pago) o una venta registrada en mostrador.
   */
  async getReservasConEstadoDePago(viajeId, { conCliente = false } = {}) {
    const reservas = await Reserva.findAll({
      where: { viajes_id: viajeId, eliminado: "no" },
      include: [
        { model: Pasajeros, required: false, where: { eliminado: "no" } },
        { model: Pago, required: false, where: { estado: "aprobado", eliminado: "no" }, attributes: ["id"] },
        {
          model: Ventas,
          required: false,
          attributes: ["id", "usuario_id"],
          include: [{ model: Usuario, as: "RegistradoPor", attributes: ["id", "nombre", "apellido"], required: false }],
        },
        ...(conCliente ? [{ model: Usuario, attributes: ["id", "nombre", "apellido", "email", "telefono"] }] : []),
      ],
      order: [["id", "ASC"]],
    });
    return reservas.map((r) => {
      const { Pagos = [], Ventas: ventas = [], ...reserva } = r.get({ plain: true });
      const venta = ventas[0];
      const quien = venta?.RegistradoPor;
      return {
        ...reserva,
        pagado: Pagos.length > 0 || ventas.length > 0,
        // Cómo se pagó y, si fue en mostrador, quién registró el cobro (null en cobros viejos).
        medioPago: Pagos.length > 0 ? "online" : venta ? "mostrador" : null,
        cobradoPor: quien ? { id: quien.id, nombre: [quien.nombre, quien.apellido].filter(Boolean).join(" ") } : null,
      };
    });
  }

  /** Pasajeros activos de un viaje, cada uno con `pagado` (el de su reserva). */
  async getPasajerosByViaje(viajeId) {
    const reservas = await this.getReservasConEstadoDePago(viajeId);
    return reservas.flatMap((r) => (r.Pasajeros || []).map((p) => ({ ...p, pagado: r.pagado })));
  }

  /** Reservas activas de un viaje con pasajeros, cliente y `pagado`. */
  async getReservasByViaje(viajeId) {
    return this.getReservasConEstadoDePago(viajeId, { conCliente: true });
  }

  async getReservasByEmpresa(empresaId, pagination = null) {
    const viajes = await Viajes.findAll({
      where: { eliminado: "no" },
      include: [{
        model: MedioTransporte,
        where: { empresa_id: empresaId }
      }]
    });

    const viajesIds = viajes.map(v => v.id);
    if (viajesIds.length === 0) return pagination ? { rows: [], count: 0 } : [];

    const result = await findMaybePaginated(Reserva, {
      where: {
        viajes_id: viajesIds,
        eliminado: "no"
      },
      include: includeListadoReservas(),
      order: [["fechaReserva", "DESC"]]
    }, pagination);
    return mapResult(result, conEstadoDePago);
  }
}

module.exports = new ReservaService();
