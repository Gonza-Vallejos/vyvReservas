/**
 * Términos y eliminación de la cuenta propia.
 */
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcrypt");
const { TOKENS, startServer, db } = require("./helpers/setup");
const cuentaService = require("../services/cuentaService");
const cuentasEliminadas = require("../utils/cuentasEliminadas");

let api;
before(async () => { api = await startServer(); });
after(async () => { await api.close(); });

/** Simula la base para eliminarCuentaPropia y devuelve lo que se escribió. */
const simularBase = async ({ perfil_id = 2, reservas = [], contrasenia = "Secreta1!" } = {}) => {
  const escrito = { usuario: null, pasajeros: null, vinculos: false, avisos: [] };
  const hash = await bcrypt.hash(contrasenia, 4);
  const originales = {
    transaction: db.sequelize.transaction,
    scope: db.Usuario.scope,
    reservas: db.Reserva.findAll,
    pasajeros: db.Pasajeros.update,
    vinculos: db.UsuarioEmpresa.destroy,
    dispositivos: db.DispositivoPush.destroy,
    notificaciones: db.Notificacion.destroy,
  };
  db.sequelize.transaction = async (fn) => fn({ LOCK: { UPDATE: "UPDATE" } });
  db.Usuario.scope = () => ({
    findOne: async ({ where }) => ({
      id: where.id,
      perfil_id,
      contrasenia: hash,
      update: async (cambios) => { escrito.usuario = cambios; },
    }),
  });
  db.Reserva.findAll = async () => reservas;
  db.Pasajeros.update = async (cambios, opciones) => { escrito.pasajeros = { cambios, opciones }; return [1]; };
  db.UsuarioEmpresa.destroy = async () => { escrito.vinculos = true; return 1; };
  db.DispositivoPush.destroy = async ({ where }) => { escrito.avisos.push(["dispositivos", where.usuario_id]); return 1; };
  db.Notificacion.destroy = async ({ where }) => { escrito.avisos.push(["notificaciones", where.usuario_id]); return 1; };
  const restaurar = () => {
    db.sequelize.transaction = originales.transaction;
    db.Usuario.scope = originales.scope;
    db.Reserva.findAll = originales.reservas;
    db.Pasajeros.update = originales.pasajeros;
    db.UsuarioEmpresa.destroy = originales.vinculos;
    db.DispositivoPush.destroy = originales.dispositivos;
    db.Notificacion.destroy = originales.notificaciones;
  };
  return { escrito, restaurar };
};

test("eliminar cuenta: contraseña incorrecta → 400 y no toca nada", async () => {
  const { escrito, restaurar } = await simularBase();
  try {
    await assert.rejects(cuentaService.eliminarCuentaPropia(70, "otra"), (e) => e.code === "CONTRASENIA_INCORRECTA" && e.status === 400);
    assert.equal(escrito.usuario, null);
  } finally { restaurar(); }
});

test("eliminar cuenta: personal o empresa → 409 (lo hace el administrador)", async () => {
  const { escrito, restaurar } = await simularBase({ perfil_id: 4 });
  try {
    await assert.rejects(cuentaService.eliminarCuentaPropia(71, "Secreta1!"), (e) => e.code === "CUENTA_NO_ELIMINABLE" && e.status === 409);
    assert.equal(escrito.usuario, null);
  } finally { restaurar(); }
});

test("eliminar cuenta: con reservas para viajes futuros → 409", async () => {
  const { escrito, restaurar } = await simularBase({
    reservas: [{ id: 9, eliminado: "no", Viaje: { fechaViaje: "2999-01-01" } }],
  });
  try {
    await assert.rejects(cuentaService.eliminarCuentaPropia(72, "Secreta1!"), (e) => e.code === "RESERVAS_ACTIVAS");
    assert.equal(escrito.usuario, null);
  } finally { restaurar(); }
});

test("eliminar cuenta: anonimiza usuario y pasajeros, conserva reservas y revoca la sesión", async () => {
  const { escrito, restaurar } = await simularBase({
    reservas: [
      { id: 5, eliminado: "no", Viaje: { fechaViaje: "2020-01-01" } }, // viaje pasado
      { id: 6, eliminado: "si", Viaje: { fechaViaje: "2999-01-01" } }, // cancelada
    ],
  });
  try {
    await cuentaService.eliminarCuentaPropia(73, "Secreta1!");
    assert.equal(escrito.usuario.eliminado, "si");
    assert.equal(escrito.usuario.email, "eliminado-73@eliminado.invalid");
    assert.equal(escrito.usuario.dni, -73);
    assert.equal(escrito.usuario.nombre, "Usuario");
    assert.ok(!(await bcrypt.compare("Secreta1!", escrito.usuario.contrasenia)));
    assert.equal(escrito.pasajeros.cambios.dni, 0);
    assert.equal(escrito.pasajeros.cambios.ubicacionOrigen, "");
    assert.equal(escrito.pasajeros.cambios.origenLat, null);
    assert.ok(escrito.vinculos);
    // Sin teléfonos registrados ni historial de avisos.
    assert.deepEqual(escrito.avisos, [["dispositivos", 73], ["notificaciones", 73]]);
    assert.ok(cuentasEliminadas.estaEliminada(73));
  } finally { restaurar(); }
});

test("DELETE /api/v1/auth/cuenta: pide contraseña y después la sesión deja de valer", async () => {
  const sinClave = await api.request("DELETE", "/api/v1/auth/cuenta", { token: TOKENS.CLIENTE_A, body: {} });
  assert.equal(sinClave.status, 400);

  const original = cuentaService.eliminarCuentaPropia;
  cuentaService.eliminarCuentaPropia = async (id) => { cuentasEliminadas.marcar(id); return true; };
  try {
    const ok = await api.request("DELETE", "/api/v1/auth/cuenta", { token: TOKENS.CLIENTE_A, body: { contrasenia: "x" } });
    assert.equal(ok.status, 200, ok.text);
    const despues = await api.request("GET", "/api/v1/auth/me", { token: TOKENS.CLIENTE_A });
    assert.equal(despues.status, 401);
  } finally {
    cuentaService.eliminarCuentaPropia = original;
  }
});
