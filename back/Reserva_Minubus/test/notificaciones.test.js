/**
 * Notificaciones: endpoints (siempre del usuario de la sesión) y envío push.
 */
const { test, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { Op } = require("sequelize");
const { TOKENS, startServer, db } = require("./helpers/setup");
const notificacionService = require("../services/notificacionService");

const TOKEN = "ExponentPushToken[abcdefghijklmnopqrstuv]";
const TOKEN_2 = "ExponentPushToken[zyxwvutsrqponmlkjihgfe]";

let api;
before(async () => { api = await startServer(); });
after(async () => { await api.close(); });

// Base simulada: lo que se escribió y lo que se mandó a Expo.
let escrito;
let enviadoAExpo;
let respuestaExpo;
beforeEach(() => {
  escrito = { upsert: null, destroy: [], update: null, create: null };
  enviadoAExpo = [];
  respuestaExpo = (mensajes) => ({ data: mensajes.map(() => ({ status: "ok", id: "x" })) });
  db.DispositivoPush.upsert = async (valores, opciones) => { escrito.upsert = { valores, opciones }; };
  db.DispositivoPush.findAll = async ({ where }) => (where.usuario_id === 50 ? [{ token: TOKEN }, { token: TOKEN_2 }] : []);
  db.DispositivoPush.destroy = async ({ where }) => { escrito.destroy.push(where); return 1; };
  db.Notificacion.update = async (valores, { where }) => {
    escrito.update = { valores, where };
    return [where.id === 900 && where.usuario_id === 50 ? 1 : 0];
  };
  db.Notificacion.count = async () => 3;
  db.Notificacion.findAndCountAll = async ({ where }) => ({ rows: [{ id: 900, usuario_id: where.usuario_id }], count: 1 });
  db.Notificacion.create = async (valores) => { escrito.create = valores; return { id: 900, ...valores }; };
  notificacionService.postExpo = async (mensajes) => { enviadoAExpo.push(...mensajes); return respuestaExpo(mensajes); };
});

/* ------------------------------ Endpoints ------------------------------ */

test("sin sesión no se accede a las notificaciones", async () => {
  assert.equal((await api.request("GET", "/api/v1/notificaciones")).status, 401);
  assert.equal((await api.request("POST", "/api/v1/notificaciones/dispositivos", { body: { token: TOKEN, plataforma: "android" } })).status, 401);
});

test("registrar teléfono: se guarda para el usuario de la sesión, aunque el body diga otro", async () => {
  const r = await api.request("POST", "/api/v1/notificaciones/dispositivos", {
    token: TOKENS.CLIENTE_A,
    body: { token: TOKEN, plataforma: "android", usuario_id: 51, usuarioId: 51 },
  });
  assert.equal(r.status, 201);
  assert.equal(escrito.upsert.valores.usuario_id, 50);
  assert.equal(escrito.upsert.valores.token, TOKEN);
  assert.deepEqual(escrito.upsert.opciones.conflictFields, ["token"]);
});

test("registrar teléfono: token o plataforma inválidos → 400", async () => {
  for (const body of [
    { token: "cualquiera", plataforma: "android" },
    { token: "ExponentPushToken[<script>]", plataforma: "android" },
    { token: TOKEN, plataforma: "windows" },
    { plataforma: "android" },
  ]) {
    const r = await api.request("POST", "/api/v1/notificaciones/dispositivos", { token: TOKENS.CLIENTE_A, body });
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.equal(escrito.upsert, null);
});

test("quitar teléfono: solo borra el token si es del usuario de la sesión", async () => {
  const r = await api.request("DELETE", "/api/v1/notificaciones/dispositivos", { token: TOKENS.CLIENTE_A, body: { token: TOKEN } });
  assert.equal(r.status, 200);
  assert.deepEqual(escrito.destroy, [{ usuario_id: 50, token: TOKEN }]);
});

test("listar y contar: siempre las propias", async () => {
  const lista = await api.request("GET", "/api/v1/notificaciones?usuarioId=51", { token: TOKENS.CLIENTE_A });
  assert.equal(lista.status, 200);
  assert.equal(lista.json.data[0].usuarioId, 50);
  assert.equal(lista.json.meta.total, 1);
  const cant = await api.request("GET", "/api/v1/notificaciones/no-leidas", { token: TOKENS.CHOFER_1 });
  assert.equal(cant.status, 200);
  assert.equal(cant.json.data.cantidad, 3);
});

test("marcar leída: la propia sí; la de otro usuario → 404", async () => {
  const propia = await api.request("PATCH", "/api/v1/notificaciones/900", { token: TOKENS.CLIENTE_A, body: { leida: true } });
  assert.equal(propia.status, 200);
  assert.deepEqual(escrito.update.where, { id: 900, usuario_id: 50 });

  const ajena = await api.request("PATCH", "/api/v1/notificaciones/900", { token: TOKENS.CHOFER_1, body: { leida: true } });
  assert.equal(ajena.status, 404);

  const mal = await api.request("PATCH", "/api/v1/notificaciones/900", { token: TOKENS.CLIENTE_A, body: { leida: "si" } });
  assert.equal(mal.status, 400);
});

/* -------------------------------- Envío -------------------------------- */

test("reserva creada: guarda el aviso y lo manda a todos los teléfonos del usuario", async () => {
  await notificacionService.reservaCreada({
    id: 300,
    usuarios_id: 50,
    Viaje: { origenLocalidad: "Corrientes", destinoLocalidad: "Resistencia", fechaViaje: "2026-12-22T00:00:00.000Z", horarioSalida: "07:30:00" },
    Pasajeros: [{ eliminado: "no" }, { eliminado: "no" }, { eliminado: "si" }],
  });
  assert.equal(escrito.create.usuario_id, 50);
  assert.equal(escrito.create.reserva_id, 300);
  assert.equal(escrito.create.tipo, "reserva_creada");
  assert.equal(escrito.create.mensaje, "Corrientes → Resistencia · mar 22/12, 07:30 h · 2 asientos");
  assert.deepEqual(enviadoAExpo.map((m) => m.to), [TOKEN, TOKEN_2]);
  assert.equal(enviadoAExpo[0].title, "Reserva creada");
  assert.deepEqual(enviadoAExpo[0].data, { tipo: "reserva_creada", notificacionId: 900, reservaId: 300 });
});

test("el mismo aviso de una reserva no se manda dos veces", async () => {
  db.Notificacion.create = async () => { const e = new Error("dup"); e.name = "SequelizeUniqueConstraintError"; throw e; };
  const r = await notificacionService.notificar(50, { tipo: "reserva_creada", titulo: "t", mensaje: "m", reservaId: 300 });
  assert.equal(r, null);
  assert.equal(enviadoAExpo.length, 0);
});

test("teléfono sin la app (DeviceNotRegistered) → se borra su token", async () => {
  respuestaExpo = () => ({
    data: [
      { status: "ok", id: "a" },
      { status: "error", message: "not registered", details: { error: "DeviceNotRegistered" } },
    ],
  });
  await notificacionService.notificar(50, { tipo: "reserva_creada", titulo: "t", mensaje: "m", reservaId: 301 });
  assert.equal(escrito.destroy.length, 1);
  assert.deepEqual(escrito.destroy[0].token[Object.getOwnPropertySymbols(escrito.destroy[0].token)[0]], [TOKEN_2]);
});

test("si Expo falla, el aviso no rompe nada (queda en el historial)", async () => {
  notificacionService.postExpo = async () => { throw new Error("Expo caído"); };
  const r = await notificacionService.notificar(50, { tipo: "reserva_creada", titulo: "t", mensaje: "m", reservaId: 302 });
  assert.equal(r.id, 900);
});

/* --------------------------- Web Push (navegador) --------------------------- */

const crypto = require("node:crypto");
const webpush = require("web-push");

const suscripcionWeb = (endpoint = "https://fcm.googleapis.com/fcm/send/abc123:APA91bXYZ") => {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  return {
    endpoint,
    expirationTime: null,
    keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") },
  };
};

const conVapid = async (fn) => {
  const env = { ...process.env };
  const claves = webpush.generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = claves.publicKey;
  process.env.VAPID_PRIVATE_KEY = claves.privateKey;
  try {
    return await fn(claves);
  } finally {
    process.env = env;
  }
};

test("web: sin claves VAPID en el servidor, clave-web y el registro responden 503", async () => {
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  assert.equal((await api.request("GET", "/api/v1/notificaciones/clave-web", { token: TOKENS.CLIENTE_A })).status, 503);
  const r = await api.request("POST", "/api/v1/notificaciones/dispositivos", {
    token: TOKENS.CLIENTE_A, body: { plataforma: "web", suscripcion: suscripcionWeb() },
  });
  assert.equal(r.status, 503);
  assert.equal(escrito.upsert, null);
});

test("web: devuelve la clave pública y registra el navegador con la suscripción limpia", async () => {
  await conVapid(async (claves) => {
    const clave = await api.request("GET", "/api/v1/notificaciones/clave-web", { token: TOKENS.CLIENTE_A });
    assert.equal(clave.json.data.clavePublica, claves.publicKey);

    const s = suscripcionWeb();
    const r = await api.request("POST", "/api/v1/notificaciones/dispositivos", {
      token: TOKENS.CLIENTE_A, body: { plataforma: "web", suscripcion: { ...s, extra: "x" }, usuario_id: 51 },
    });
    assert.equal(r.status, 201);
    assert.equal(escrito.upsert.valores.usuario_id, 50);
    assert.equal(escrito.upsert.valores.plataforma, "web");
    assert.equal(escrito.upsert.valores.token, s.endpoint);
    assert.deepEqual(escrito.upsert.valores.suscripcion, { endpoint: s.endpoint, keys: s.keys });
  });
});

test("web: solo se aceptan servicios de push conocidos (evita que el servidor llame URLs arbitrarias)", async () => {
  await conVapid(async () => {
    for (const endpoint of [
      "http://fcm.googleapis.com/fcm/send/x",
      "https://localhost/push",
      "https://169.254.169.254/latest/meta-data",
      "https://fcm.googleapis.com.atacante.com/x",
      "https://user:pass@fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://atacante.com/?fcm.googleapis.com",
    ]) {
      const r = await api.request("POST", "/api/v1/notificaciones/dispositivos", {
        token: TOKENS.CLIENTE_A, body: { plataforma: "web", suscripcion: suscripcionWeb(endpoint) },
      });
      assert.equal(r.status, 400, endpoint);
    }
    const sinClaves = await api.request("POST", "/api/v1/notificaciones/dispositivos", {
      token: TOKENS.CLIENTE_A, body: { plataforma: "web", suscripcion: { endpoint: "https://fcm.googleapis.com/fcm/send/x" } },
    });
    assert.equal(sinClaves.status, 400);
    assert.equal(escrito.upsert, null);

    for (const endpoint of [
      "https://updates.push.services.mozilla.com/wpush/v2/gAAAAABk",
      "https://web.push.apple.com/QGuYp1w",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
    ]) {
      const r = await api.request("POST", "/api/v1/notificaciones/dispositivos", {
        token: TOKENS.CLIENTE_A, body: { plataforma: "web", suscripcion: suscripcionWeb(endpoint) },
      });
      assert.equal(r.status, 201, endpoint);
    }
  });
});

test("web: quitar el navegador por su endpoint (solo el propio)", async () => {
  const endpoint = "https://fcm.googleapis.com/fcm/send/abc123";
  const r = await api.request("DELETE", "/api/v1/notificaciones/dispositivos", { token: TOKENS.CLIENTE_A, body: { token: endpoint } });
  assert.equal(r.status, 200);
  assert.deepEqual(escrito.destroy, [{ usuario_id: 50, token: endpoint }]);
  const mal = await api.request("DELETE", "/api/v1/notificaciones/dispositivos", { token: TOKENS.CLIENTE_A, body: { token: "https://atacante.com/x" } });
  assert.equal(mal.status, 400);
});

test("web: el aviso llega a teléfonos y navegadores; la suscripción dada de baja (410) se borra", async () => {
  await conVapid(async () => {
    const vivo = suscripcionWeb("https://fcm.googleapis.com/fcm/send/vivo");
    const muerto = suscripcionWeb("https://updates.push.services.mozilla.com/wpush/v2/muerto");
    db.DispositivoPush.findAll = async () => [
      { token: TOKEN, plataforma: "android", suscripcion: null },
      { token: vivo.endpoint, plataforma: "web", suscripcion: vivo },
      { token: muerto.endpoint, plataforma: "web", suscripcion: muerto },
    ];
    const enviadosWeb = [];
    const postWebPush = notificacionService.postWebPush;
    notificacionService.postWebPush = async (suscripcion, payload) => {
      if (suscripcion.endpoint === muerto.endpoint) {
        const e = new Error("Gone"); e.statusCode = 410; throw e;
      }
      enviadosWeb.push(JSON.parse(payload));
    };

    try {
      await notificacionService.notificar(50, { tipo: "reserva_creada", titulo: "Reserva creada", mensaje: "m", reservaId: 300 });
    } finally {
      notificacionService.postWebPush = postWebPush;
    }
    assert.deepEqual(enviadoAExpo.map((m) => m.to), [TOKEN]);
    assert.equal(enviadosWeb.length, 1);
    assert.equal(enviadosWeb[0].url, "/confirmacion/300");
    assert.equal(enviadosWeb[0].title, "Reserva creada");
    assert.equal(enviadosWeb[0].tag, "reserva_creada-300");
    assert.equal(escrito.destroy.length, 1);
    assert.deepEqual(escrito.destroy[0].token[Op.in], [muerto.endpoint]);
  });
});

test("web: con la suscripción guardada, web-push arma un envío cifrado y firmado con VAPID", async () => {
  await conVapid(async () => {
    const pushWeb = require("../utils/pushWeb");
    const guardada = pushWeb.normalizarSuscripcion(suscripcionWeb());
    const detalles = webpush.generateRequestDetails(guardada, JSON.stringify({ title: "t" }), {
      vapidDetails: { subject: "mailto:a@b.c", publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY },
    });
    assert.equal(detalles.endpoint, guardada.endpoint);
    assert.match(detalles.headers.Authorization, /^vapid t=/);
    assert.equal(detalles.headers["Content-Encoding"], "aes128gcm");
  });
});
