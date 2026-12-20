/**
 * Entorno de pruebas: levanta la app real (app.js) con la base de datos simulada.
 *
 * Datos de prueba:
 *   Empresa 1: transporte 100, viaje 200, reserva 300 (cliente 50), pasajero 400, chofer 60
 *   Empresa 2: transporte 101, viaje 201, reserva 301 (cliente 51), pasajero 401, chofer 61
 *   Empresa 1 también: viaje 202 (asignado al chofer 62, no al 60), reserva 302
 *   Asignación de choferes: viaje 200 → chofer 60, 201 → chofer 61, 202 → chofer 62
 *   Admin: usuario 1
 */
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgres://u:p@localhost:1/test";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.MERCADO_PAGO_WEBHOOK_SECRET = "whsecret";
process.env.LOG_LEVEL = "error";

const jwt = require("jsonwebtoken");
const db = require("../../models");

const fixtures = {
  transportes: { 100: 1, 101: 2 },
  viajes: { 200: 100, 201: 101, 202: 100 },
  reservas: {
    300: { usuarios_id: 50, viajes_id: 200 },
    301: { usuarios_id: 51, viajes_id: 201 },
    302: { usuarios_id: 50, viajes_id: 202 },
  },
  // viaje → id de la asociación chofer–empresa (usuarioEmpresa_id); asociación → usuario chofer
  choferDeViaje: { 200: 600, 201: 601, 202: 602 },
  asociaciones: { 600: 60, 601: 61, 602: 62 },
  pasajeros: { 400: 300, 401: 301 },
  usuarios: { 1: { perfil_id: 1 }, 50: { perfil_id: 2 }, 51: { perfil_id: 2 }, 60: { perfil_id: 4 }, 61: { perfil_id: 4 }, 62: { perfil_id: 4 } },
  empresaDeUsuario: { 60: 1, 61: 2, 62: 1 },
};

// ---- Modelos simulados (solo lo que usa el control de acceso y los validadores) ----
db.MedioTransporte.findOne = async ({ where }) =>
  fixtures.transportes[where.id] ? { id: Number(where.id), empresa_id: fixtures.transportes[where.id] } : null;
db.Viajes.findOne = async ({ where }) => {
  const t = fixtures.viajes[where.id];
  return t
    ? {
        id: Number(where.id),
        medioTransporte_id: t,
        usuarioEmpresa_id: fixtures.choferDeViaje[where.id] ?? null,
        cantPasajeros: 10,
        MedioTransporte: { empresa_id: fixtures.transportes[t] },
      }
    : null;
};
db.Reserva.findOne = async ({ where }) => (fixtures.reservas[where.id] ? { id: Number(where.id), ...fixtures.reservas[where.id] } : null);
db.Reserva.findAll = async ({ where }) =>
  Object.entries(fixtures.reservas)
    .filter(([, r]) => !where?.viajes_id || r.viajes_id === Number(where.viajes_id))
    .map(([id, r]) => {
      const plain = { id: Number(id), ...r, Pasajeros: [{ id: 400, nombre: "Ana" }], Pagos: Number(id) === 300 ? [{ id: 1 }] : [], Ventas: [] };
      return { ...plain, get: () => plain };
    });
db.Pasajeros.findOne = async ({ where }) => (fixtures.pasajeros[where.id] ? { id: Number(where.id), reserva_id: fixtures.pasajeros[where.id] } : null);
db.Usuario.findOne = async ({ where }) => (fixtures.usuarios[where.id] ? { id: Number(where.id), ...fixtures.usuarios[where.id] } : null);
db.Usuario.findByPk = async (id) => ({ id });
db.UsuarioEmpresa.findOne = async ({ where }) => {
  if (where.id != null) {
    const usuario = fixtures.asociaciones[where.id];
    return usuario ? { id: Number(where.id), id_usuario: usuario, id_empresa: fixtures.empresaDeUsuario[usuario] } : null;
  }
  return fixtures.empresaDeUsuario[where.id_usuario] ? { id_empresa: fixtures.empresaDeUsuario[where.id_usuario] } : null;
};
db.sequelize.authenticate = async () => {};

const app = require("../../app");

const token = (id, perfil_id, empresa_id = null) => jwt.sign({ id, perfil_id, empresa_id }, process.env.JWT_SECRET);
const TOKENS = {
  ADMIN: token(1, 1),
  CLIENTE_A: token(50, 2),
  EMPRESA_1: token(70, 5, 1),
  MOSTRADOR_1: token(71, 3, 1),
  CHOFER_1: token(60, 4, 1),
};

/** Levanta el servidor en un puerto libre y devuelve un cliente HTTP mínimo. */
const startServer = () =>
  new Promise((resolve) => {
    const server = app.listen(0, () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      const request = async (method, url, { token: t, body, headers = {}, redirect = "follow" } = {}) => {
        const res = await fetch(base + url, {
          method,
          headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}), ...headers },
          body: body ? JSON.stringify(body) : undefined,
          redirect,
        });
        const text = await res.text();
        let json = null;
        try { json = JSON.parse(text); } catch { /* no JSON */ }
        return { status: res.status, headers: res.headers, text, json };
      };
      resolve({ server, request, close: () => new Promise((r) => server.close(r)) });
    });
  });

module.exports = { app, db, fixtures, TOKENS, startServer };
