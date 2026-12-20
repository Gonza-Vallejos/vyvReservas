/**
 * Eliminación de la cuenta propia (derecho de supresión, Ley 25.326; requisito de Google Play).
 *
 * No se borra la fila: se anonimiza. Los datos personales del usuario y de los
 * pasajeros de sus reservas se reemplazan; se conservan las reservas, pagos y
 * ventas (montos y fechas) porque son registros contables que hay que guardar.
 */
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const { Op } = require("sequelize");
const { sequelize, Usuario, UsuarioEmpresa, Reserva, Pasajeros, Viajes } = require("../models");
const { PROFILES } = require("../utils/constants");
const { AppError, ConflictError, NotFoundError } = require("../utils/AppError");
const cuentasEliminadas = require("../utils/cuentasEliminadas");
const appLogger = require("../utils/logger");
const notificacionService = require("./notificacionService");

/** Fecha de hoy en Argentina (AAAA-MM-DD). */
const hoyEnArgentina = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());

class CuentaService {
  async eliminarCuentaPropia(usuarioId, contrasenia) {
    const id = Number(usuarioId);

    await sequelize.transaction(async (t) => {
      const usuario = await Usuario.scope("withSecrets").findOne({
        where: { id, eliminado: "no" },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (!usuario) throw new NotFoundError("Usuario");

      const coincide = await bcrypt.compare(String(contrasenia || ""), usuario.contrasenia);
      if (!coincide) throw new AppError("La contraseña no es correcta.", 400, "CONTRASENIA_INCORRECTA");

      // Las cuentas de personal y de empresas dependen de la empresa: las da de baja el administrador.
      if (Number(usuario.perfil_id) !== PROFILES.CLIENTE) {
        throw new ConflictError(
          "Las cuentas de empresas y de su personal las da de baja el administrador de la plataforma. Escribinos para pedirlo.",
          "CUENTA_NO_ELIMINABLE"
        );
      }

      const reservas = await Reserva.findAll({
        where: { usuarios_id: id },
        attributes: ["id", "eliminado"],
        include: [{ model: Viajes, attributes: ["fechaViaje"] }],
        transaction: t,
      });
      const hoy = hoyEnArgentina();
      const pendientes = reservas.filter((r) => r.eliminado === "no" && String(r.Viaje?.fechaViaje || "") >= hoy);
      if (pendientes.length > 0) {
        throw new ConflictError(
          `Tenés ${pendientes.length === 1 ? "una reserva activa" : `${pendientes.length} reservas activas`} para viajes que todavía no salieron. Cancelalas antes de eliminar la cuenta.`,
          "RESERVAS_ACTIVAS"
        );
      }

      // Pasajeros de sus reservas: sin nombre, DNI ni direcciones.
      const reservaIds = reservas.map((r) => r.id);
      if (reservaIds.length > 0) {
        await Pasajeros.update(
          {
            nombre: "Pasajero",
            apellido: "eliminado",
            dni: 0,
            ubicacionOrigen: "",
            ubicacionDestino: "",
            origenLat: null,
            origenLng: null,
            destinoLat: null,
            destinoLng: null,
          },
          { where: { reserva_id: { [Op.in]: reservaIds } }, transaction: t }
        );
      }

      await UsuarioEmpresa.destroy({ where: { id_usuario: id }, transaction: t });
      // Sin teléfonos registrados ni historial de avisos: no le llega nada más.
      await notificacionService.borrarDeUsuario(id, t);

      // Valores únicos que no identifican a nadie (dni, email, usuario y teléfono son UNIQUE).
      await usuario.update(
        {
          nombre: "Usuario",
          apellido: "eliminado",
          dni: -id,
          telefono: `eliminado-${id}`,
          email: `eliminado-${id}@eliminado.invalid`,
          usuario: `eliminado_${id}`,
          contrasenia: await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10),
          verificado: false,
          tokenVerificacion: null,
          recuperacionToken: null,
          recuperacionTokenExpira: null,
          eliminado: "si",
        },
        { transaction: t }
      );
    });

    cuentasEliminadas.marcar(id);
    appLogger.info("cuenta_eliminada", { usuarioId: id });
    return true;
  }
}

module.exports = new CuentaService();
