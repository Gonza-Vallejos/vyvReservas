/**
 * Notificaciones: historial en la app (campanita) + push al teléfono.
 *
 * Push en Android/iOS: el backend manda el mensaje al servicio de Expo, que lo entrega
 * por Firebase Cloud Messaging (Android) o APNs (iOS). Con EXPO_ACCESS_TOKEN (y
 * "Enhanced push security" activado en expo.dev) solo este servidor puede enviar push
 * a la app, aunque alguien consiga un token.
 *
 * Push en la web: Web Push con claves VAPID (utils/pushWeb.js), directo al servicio de
 * push del navegador. Solo la web instalada o con la pestaña permitida los recibe.
 *
 * Reglas:
 *  - Enviar un aviso nunca rompe la operación que lo origina (reserva, pago, etc.).
 *  - El mismo aviso de una reserva (usuario + reserva + tipo) se guarda y envía una sola vez.
 *  - El texto se ve con el teléfono bloqueado: solo ruta, fecha y hora. Nada de DNI ni montos.
 */
const { Op } = require("sequelize");
const { Notificacion, DispositivoPush } = require("../models");
const { findMaybePaginated } = require("../utils/pagination");
const appLogger = require("../utils/logger");
const pushWeb = require("../utils/pushWeb");

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_LOTE_MAXIMO = 100; // límite de mensajes por request de Expo
const MAX_DISPOSITIVOS_POR_USUARIO = 10;
const TOKEN_EXPO = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/;
const PLATAFORMAS = ["android", "ios", "web"];

const TIPOS = Object.freeze({
  RESERVA_CREADA: "reserva_creada",
});

/** Últimos caracteres del token, para los logs (el token completo no se registra). */
const tokenCorto = (token) => `…${String(token).slice(-6, -1)}`;

/** "lun 22/12". Las fechas de viaje se guardan como fecha sin hora (medianoche UTC). */
const formatoFecha = (valor) => {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "";
  const partes = new Intl.DateTimeFormat("es-AR", {
    timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit",
  }).formatToParts(fecha);
  const parte = (tipo) => partes.find((p) => p.type === tipo)?.value || "";
  return `${parte("weekday").replace(".", "")} ${parte("day")}/${parte("month")}`;
};

/** "07:30:00" → "07:30". */
const formatoHora = (valor) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(valor || ""));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
};

/** "Corrientes → Resistencia · lun 22/12, 07:30 h". */
const resumenViaje = (viaje) => {
  const ruta = [viaje?.origenLocalidad, viaje?.destinoLocalidad].filter(Boolean).join(" → ");
  const fecha = formatoFecha(viaje?.fechaViaje);
  const hora = formatoHora(viaje?.horarioSalida);
  const cuando = [fecha, hora && `${hora} h`].filter(Boolean).join(", ");
  return [ruta, cuando].filter(Boolean).join(" · ");
};

class NotificacionService {
  constructor() {
    this.TIPOS = TIPOS;
  }

  esTokenValido(token) {
    return typeof token === "string" && token.length <= 255 && TOKEN_EXPO.test(token);
  }

  /* ---------------------------- Dispositivos ---------------------------- */

  /**
   * Registra el teléfono o navegador para el usuario de la sesión. Si ya era de otra
   * cuenta (otra persona inició sesión ahí), pasa a esta.
   * Teléfono: { token, plataforma: "android"|"ios" }. Web: { plataforma: "web", suscripcion }.
   */
  async registrarDispositivo(usuarioId, { token, plataforma, suscripcion = null }) {
    if (!PLATAFORMAS.includes(plataforma)) throw new Error("PLATAFORMA_INVALIDA");
    let valores;
    if (plataforma === "web") {
      const limpia = pushWeb.normalizarSuscripcion(suscripcion);
      if (!limpia) throw new Error("SUSCRIPCION_WEB_INVALIDA");
      valores = { token: limpia.endpoint, suscripcion: limpia };
    } else {
      if (!this.esTokenValido(token)) throw new Error("TOKEN_PUSH_INVALIDO");
      valores = { token, suscripcion: null };
    }

    await DispositivoPush.upsert(
      { usuario_id: Number(usuarioId), plataforma, ...valores, updatedAt: new Date() },
      { conflictFields: ["token"] }
    );

    // Tope de teléfonos por cuenta: se quitan los que hace más tiempo no se usan.
    const sobrantes = await DispositivoPush.findAll({
      where: { usuario_id: Number(usuarioId) },
      attributes: ["id"],
      order: [["updatedAt", "DESC"]],
      offset: MAX_DISPOSITIVOS_POR_USUARIO,
    });
    if (sobrantes.length > 0) {
      await DispositivoPush.destroy({ where: { id: { [Op.in]: sobrantes.map((d) => d.id) } } });
    }
    return true;
  }

  /** Quita el teléfono o navegador (al cerrar sesión). Solo el propio: nunca uno de otra cuenta. */
  async quitarDispositivo(usuarioId, token) {
    return DispositivoPush.destroy({ where: { usuario_id: Number(usuarioId), token: String(token) } });
  }

  /** Quita todos los teléfonos y avisos de un usuario (al eliminar la cuenta). */
  async borrarDeUsuario(usuarioId, transaction) {
    const where = { usuario_id: Number(usuarioId) };
    await DispositivoPush.destroy({ where, transaction });
    await Notificacion.destroy({ where, transaction });
  }

  /* ------------------------------ Historial ----------------------------- */

  async listar(usuarioId, pagination) {
    return findMaybePaginated(
      Notificacion,
      {
        where: { usuario_id: Number(usuarioId) },
        attributes: ["id", "tipo", "titulo", "mensaje", "reserva_id", "datos", "leida", "createdAt"],
        order: [["createdAt", "DESC"], ["id", "DESC"]],
      },
      pagination
    );
  }

  async contarNoLeidas(usuarioId) {
    return Notificacion.count({ where: { usuario_id: Number(usuarioId), leida: false } });
  }

  /** Marca un aviso propio. Devuelve false si no existe o es de otro usuario. */
  async marcarLeida(usuarioId, id, leida = true) {
    const [filas] = await Notificacion.update(
      { leida: Boolean(leida) },
      { where: { id: Number(id), usuario_id: Number(usuarioId) } }
    );
    return filas > 0;
  }

  async marcarTodas(usuarioId, leida = true) {
    const [filas] = await Notificacion.update(
      { leida: Boolean(leida) },
      { where: { usuario_id: Number(usuarioId), leida: !leida } }
    );
    return filas;
  }

  /* ------------------------------- Envío -------------------------------- */

  /**
   * Guarda el aviso y lo manda a los teléfonos del usuario. Nunca lanza errores.
   * Devuelve la notificación creada, o null si ya se había enviado o falló.
   */
  async notificar(usuarioId, { tipo, titulo, mensaje, reservaId = null, datos = null }) {
    let notificacion;
    try {
      notificacion = await Notificacion.create({
        usuario_id: Number(usuarioId),
        reserva_id: reservaId ? Number(reservaId) : null,
        tipo,
        titulo,
        mensaje,
        datos,
      });
    } catch (error) {
      if (error?.name === "SequelizeUniqueConstraintError") return null; // ya se avisó
      appLogger.error("notificacion_guardar_fallo", { usuarioId, tipo, ...appLogger.errorDetails(error) });
      return null;
    }

    try {
      const dispositivos = await DispositivoPush.findAll({
        where: { usuario_id: Number(usuarioId) },
        attributes: ["token", "plataforma", "suscripcion"],
      });
      const data = { tipo, notificacionId: notificacion.id, ...(reservaId ? { reservaId: Number(reservaId) } : {}) };
      const web = dispositivos.filter((d) => d.plataforma === "web");
      const tokens = dispositivos
        .filter((d) => d.plataforma !== "web")
        .map((d) => d.token)
        .filter((t) => this.esTokenValido(t));
      // Un canal que falla no impide el otro.
      const envios = [];
      if (tokens.length > 0) envios.push(this.enviarPush(tokens, { title: titulo, body: mensaje, data }));
      if (web.length > 0) envios.push(this.enviarWebPush(web, { title: titulo, body: mensaje, data }));
      const resultados = await Promise.allSettled(envios);
      resultados
        .filter((r) => r.status === "rejected")
        .forEach((r) => appLogger.error("notificacion_push_fallo", { usuarioId, tipo, ...appLogger.errorDetails(r.reason) }));
    } catch (error) {
      appLogger.error("notificacion_push_fallo", { usuarioId, tipo, ...appLogger.errorDetails(error) });
    }
    return notificacion;
  }

  /**
   * Envía un mensaje a varios tokens por Expo. Quita los tokens de teléfonos
   * que ya no tienen la app (DeviceNotRegistered).
   */
  async enviarPush(tokens, { title, body, data }) {
    const headers = { Accept: "application/json", "Content-Type": "application/json" };
    if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;

    for (let i = 0; i < tokens.length; i += EXPO_LOTE_MAXIMO) {
      const lote = tokens.slice(i, i + EXPO_LOTE_MAXIMO);
      const mensajes = lote.map((to) => ({
        to, title, body, data, sound: "default", priority: "high", channelId: "default",
      }));

      const respuesta = await this.postExpo(mensajes, headers);
      const tickets = Array.isArray(respuesta?.data) ? respuesta.data : [];
      const invalidos = [];
      tickets.forEach((ticket, idx) => {
        if (ticket?.status !== "error") return;
        const codigo = ticket.details?.error;
        if (codigo === "DeviceNotRegistered") invalidos.push(lote[idx]);
        appLogger.warn("push_rechazado", { codigo, mensaje: ticket.message, token: tokenCorto(lote[idx]) });
      });
      if (invalidos.length > 0) {
        await DispositivoPush.destroy({ where: { token: { [Op.in]: invalidos } } });
      }
    }
  }

  /**
   * Envía a navegadores (Web Push). Borra las suscripciones que el navegador dio de baja
   * (404/410: el usuario quitó el permiso o desinstaló la web).
   */
  async enviarWebPush(dispositivos, { title, body, data }) {
    if (!pushWeb.configurar()) {
      appLogger.warn("push_web_sin_configurar", { cantidad: dispositivos.length });
      return;
    }
    const url = data?.reservaId ? `/confirmacion/${data.reservaId}` : "/notificaciones";
    const payload = JSON.stringify({
      title,
      body,
      url,
      tag: data?.reservaId ? `${data.tipo}-${data.reservaId}` : data?.tipo,
      ...data,
    });
    const vencidos = [];
    await Promise.all(dispositivos.map(async (d) => {
      try {
        await this.postWebPush(d.suscripcion, payload);
      } catch (error) {
        if (error?.statusCode === 404 || error?.statusCode === 410) vencidos.push(d.token);
        appLogger.warn("push_web_rechazado", { status: error?.statusCode, mensaje: error?.body || error?.message });
      }
    }));
    if (vencidos.length > 0) {
      await DispositivoPush.destroy({ where: { token: { [Op.in]: vencidos } } });
    }
  }

  /** Envío a un navegador (aislado para poder simularlo en los tests). */
  async postWebPush(suscripcion, payload) {
    return pushWeb.webpush.sendNotification(suscripcion, payload, { TTL: 24 * 60 * 60, urgency: "high", timeout: 10000 });
  }

  /** Clave pública VAPID para que el navegador se suscriba (null si no está configurado). */
  clavePublicaWeb() {
    return pushWeb.clavePublica();
  }

  /** POST al servicio de Expo (aislado para poder simularlo en los tests). */
  async postExpo(mensajes, headers) {
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(mensajes),
      signal: AbortSignal.timeout(10000),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const detalle = json?.errors?.map((e) => e.code || e.message).join(", ");
      throw new Error(`Expo push respondió ${res.status}${detalle ? `: ${detalle}` : ""}`);
    }
    return json;
  }

  /* ------------------------- Avisos de reservas ------------------------- */

  /** Aviso de reserva creada. `reserva` trae Viaje y Pasajeros (getFullReservationDetails). */
  async reservaCreada(reserva) {
    const usuarioId = reserva?.usuarios_id ?? reserva?.Usuario?.id;
    if (!usuarioId) return null;
    const activos = (reserva.Pasajeros || []).filter((p) => p.eliminado !== "si").length || 1;
    const asientos = activos === 1 ? "1 asiento" : `${activos} asientos`;
    return this.notificar(usuarioId, {
      tipo: TIPOS.RESERVA_CREADA,
      titulo: "Reserva creada",
      mensaje: `${resumenViaje(reserva.Viaje)} · ${asientos}`,
      reservaId: reserva.id,
    });
  }
}

const service = new NotificacionService();
service._internos = { resumenViaje, formatoFecha, formatoHora };
module.exports = service;
