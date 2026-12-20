/**
 * Control de acceso a nivel de recurso (evita IDOR).
 *
 * Reglas generales:
 *  - Administrador: acceso total.
 *  - Empresa / Mostrador / Chofer: solo recursos de su propia empresa.
 *  - Cliente: solo sus propios recursos.
 *
 * Todos los middlewares deben usarse DESPUÉS de autenticarToken.
 */
const {
  Reserva,
  Pasajeros,
  Viajes,
  MedioTransporte,
  UsuarioEmpresa,
} = require("../models");
const { PROFILES } = require("../constants/permissions");
const { sendError } = require("../utils/responseHandler");
const appLogger = require("../utils/logger");

const STAFF_PROFILES = [PROFILES.EMPRESA, PROFILES.MOSTRADOR, PROFILES.CHOFER];

const isAdmin = (user) => user?.perfil_id === PROFILES.ADMINISTRADOR;
const isStaff = (user) => STAFF_PROFILES.includes(user?.perfil_id);
const isCliente = (user) => user?.perfil_id === PROFILES.CLIENTE;
const isChofer = (user) => user?.perfil_id === PROFILES.CHOFER;

const toId = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const sameEmpresa = (user, empresaId) =>
  isStaff(user) && user.id_empresa != null && Number(user.id_empresa) === Number(empresaId);

/* ------------------------------------------------------------------ */
/* Resolución de la empresa dueña de cada recurso                      */
/* ------------------------------------------------------------------ */

const empresaIdDeTransporte = async (transporteId) => {
  const t = await MedioTransporte.findOne({
    where: { id: transporteId, eliminado: "no" },
    attributes: ["id", "empresa_id"],
  });
  return t ? { exists: true, empresaId: t.empresa_id } : { exists: false };
};

const empresaIdDeViaje = async (viajeId) => {
  const v = await Viajes.findOne({
    where: { id: viajeId },
    attributes: ["id", "medioTransporte_id"],
    include: [{ model: MedioTransporte, attributes: ["empresa_id"] }],
  });
  return v ? { exists: true, empresaId: v.MedioTransporte?.empresa_id ?? null } : { exists: false };
};

const infoReserva = async (reservaId) => {
  const r = await Reserva.findOne({
    where: { id: reservaId, eliminado: "no" },
    attributes: ["id", "usuarios_id", "viajes_id"],
  });
  if (!r) return { exists: false };
  const { empresaId } = await empresaIdDeViaje(r.viajes_id);
  return { exists: true, usuarioId: r.usuarios_id, empresaId, viajeId: r.viajes_id };
};

/**
 * ¿El viaje está asignado a este chofer? El viaje guarda `usuarioEmpresa_id`
 * (la asociación chofer–empresa), que apunta al usuario chofer.
 */
const choferAsignadoAViaje = async (user, viajeId) => {
  const v = await Viajes.findOne({ where: { id: viajeId }, attributes: ["id", "usuarioEmpresa_id"] });
  if (!v?.usuarioEmpresa_id) return false;
  const asoc = await UsuarioEmpresa.findOne({ where: { id: v.usuarioEmpresa_id } });
  return !!asoc && Number(asoc.id_usuario) === Number(user.id);
};

const empresaIdDeUsuario = async (usuarioId) => {
  const ue = await UsuarioEmpresa.findOne({ where: { id_usuario: usuarioId } });
  return ue ? ue.id_empresa : null;
};

/* ------------------------------------------------------------------ */
/* Reglas de acceso                                                    */
/* ------------------------------------------------------------------ */

const puedeAccederReserva = (user, info) => {
  if (isAdmin(user)) return true;
  if (isCliente(user)) return Number(info.usuarioId) === Number(user.id);
  return sameEmpresa(user, info.empresaId);
};

/* ------------------------------------------------------------------ */
/* Fábrica genérica                                                    */
/* ------------------------------------------------------------------ */

/**
 * @param {(req) => Promise<{exists: boolean, allowed: boolean}>} check
 * @param {string} recurso nombre para los mensajes de error
 */
const guard = (check, recurso) => async (req, res, next) => {
  try {
    const { exists, allowed } = await check(req);
    if (!exists) return sendError(res, `${recurso} no encontrado`, 404);
    if (!allowed) {
      appLogger.warn("resource_access_denied", {
        requestId: req.requestId,
        path: req.originalUrl,
        userId: req.usuario?.id,
        perfil: req.usuario?.perfil,
        recurso,
      });
      return sendError(res, "No tenés acceso a este recurso", 403);
    }
    next();
  } catch (error) {
    sendError(res, "Error al verificar permisos", 500, error);
  }
};

const fromParam = (param) => (req) => toId(req.params[param]);

/* ------------------------------------------------------------------ */
/* Middlewares exportados                                              */
/* ------------------------------------------------------------------ */

/** El parámetro de ruta es un id de empresa: debe ser la del usuario. */
const requireSameEmpresa = (param = "id") => (req, res, next) => {
  const empresaId = toId(req.params[param]);
  if (!empresaId) return sendError(res, "ID de empresa inválido", 400);
  if (isAdmin(req.usuario) || sameEmpresa(req.usuario, empresaId)) return next();
  appLogger.warn("empresa_access_denied", {
    requestId: req.requestId,
    path: req.originalUrl,
    userId: req.usuario?.id,
    userEmpresa: req.usuario?.id_empresa,
    empresaSolicitada: empresaId,
  });
  return sendError(res, "No tenés acceso a esta empresa", 403);
};

/**
 * Opciones:
 *  - choferSoloAsignados: un chofer solo accede si el viaje de la reserva está
 *    asignado a él (no alcanza con que sea de su empresa).
 */
const requireReservaAccess = (getId = fromParam("id"), { choferSoloAsignados = false } = {}) =>
  guard(async (req) => {
    const id = toId(getId(req));
    if (!id) return { exists: false };
    const info = await infoReserva(id);
    if (!info.exists) return info;
    let allowed = puedeAccederReserva(req.usuario, info);
    if (allowed && choferSoloAsignados && isChofer(req.usuario)) {
      allowed = await choferAsignadoAViaje(req.usuario, info.viajeId);
    }
    return { exists: true, allowed };
  }, "Reserva");

const requirePasajeroAccess = (param = "id") =>
  guard(async (req) => {
    const id = toId(req.params[param]);
    if (!id) return { exists: false };
    const p = await Pasajeros.findOne({ where: { id, eliminado: "no" }, attributes: ["id", "reserva_id"] });
    if (!p) return { exists: false };
    const info = await infoReserva(p.reserva_id);
    if (!info.exists) return { exists: false };
    return { exists: true, allowed: puedeAccederReserva(req.usuario, info) };
  }, "Pasajero");

/**
 * Viaje: staff solo de su empresa. Lectura de viajes es libre para clientes vía /disponibles.
 * Con `choferSoloAsignados`, un chofer solo accede a los viajes asignados a él.
 */
const requireViajeAccess = (getId = fromParam("id"), { choferSoloAsignados = false } = {}) =>
  guard(async (req) => {
    const id = toId(getId(req));
    if (!id) return { exists: false };
    const info = await empresaIdDeViaje(id);
    if (!info.exists) return info;
    let allowed = isAdmin(req.usuario) || sameEmpresa(req.usuario, info.empresaId);
    if (allowed && choferSoloAsignados && isChofer(req.usuario)) {
      allowed = await choferAsignadoAViaje(req.usuario, id);
    }
    return { exists: true, allowed };
  }, "Viaje");

const requireTransporteAccess = (getId = fromParam("id")) =>
  guard(async (req) => {
    const id = toId(getId(req));
    if (!id) return { exists: false };
    const info = await empresaIdDeTransporte(id);
    if (!info.exists) return info;
    return { exists: true, allowed: isAdmin(req.usuario) || sameEmpresa(req.usuario, info.empresaId) };
  }, "Transporte");

/**
 * Usuario objetivo:
 *  - el propio usuario siempre;
 *  - admin siempre;
 *  - con `staffMismaEmpresa`, el dueño de empresa (y mostrador para lectura)
 *    sobre empleados de su misma empresa. Nunca sobre administradores.
 */
const requireUsuarioAccess = ({ allowSelf = true, staffProfiles = [] } = {}) =>
  guard(async (req) => {
    const targetId = toId(req.params.id);
    if (!targetId) return { exists: false };
    const user = req.usuario;
    if (allowSelf && targetId === Number(user.id)) return { exists: true, allowed: true };
    if (isAdmin(user)) return { exists: true, allowed: true };
    if (!staffProfiles.includes(user.perfil_id) || !user.id_empresa) {
      return { exists: true, allowed: false };
    }
    const { Usuario } = require("../models");
    const target = await Usuario.findOne({ where: { id: targetId, eliminado: "no" }, attributes: ["id", "perfil_id"] });
    if (!target) return { exists: false };
    if (target.perfil_id === PROFILES.ADMINISTRADOR) return { exists: true, allowed: false };
    const empresaTarget = await empresaIdDeUsuario(targetId);
    return { exists: true, allowed: empresaTarget != null && Number(empresaTarget) === Number(user.id_empresa) };
  }, "Usuario");

module.exports = {
  isAdmin,
  isStaff,
  isCliente,
  isChofer,
  toId,
  sameEmpresa,
  empresaIdDeViaje,
  empresaIdDeTransporte,
  requireSameEmpresa,
  requireReservaAccess,
  requirePasajeroAccess,
  requireViajeAccess,
  requireTransporteAccess,
  requireUsuarioAccess,
};
