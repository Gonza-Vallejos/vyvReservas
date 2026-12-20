/**
 * Web Push (notificaciones en el navegador / web instalada).
 *
 * El navegador entrega una "suscripción": una URL de su servicio de push y dos claves
 * para cifrar el mensaje. El backend le hace un POST a esa URL al notificar, así que
 * solo se aceptan URLs de los servicios de push conocidos: si no, cualquiera podría
 * registrar una URL interna y usar el servidor para llamarla (SSRF).
 */
const webpush = require("web-push");

// Servicios de push de los navegadores (Chrome/Edge/Opera/Samsung, Firefox, Safari, Edge viejo).
const HOSTS_EXACTOS = new Set(["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"]);
const SUFIJOS = [".push.apple.com", ".notify.windows.com"];

const esEndpointPermitido = (valor) => {
  if (typeof valor !== "string" || valor.length > 2048) return false;
  let url;
  try {
    url = new URL(valor);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return false;
  const host = url.hostname.toLowerCase();
  return HOSTS_EXACTOS.has(host) || SUFIJOS.some((s) => host.endsWith(s));
};

// Claves en base64url: p256dh = punto público de 65 bytes (87 caracteres); auth = 16 bytes (22).
const P256DH = /^[A-Za-z0-9_-]{86,88}={0,2}$/;
const AUTH = /^[A-Za-z0-9_-]{21,24}={0,2}$/;

/** Devuelve la suscripción limpia ({ endpoint, keys: { p256dh, auth } }) o null si no es válida. */
const normalizarSuscripcion = (s) => {
  const endpoint = s?.endpoint;
  const p256dh = s?.keys?.p256dh;
  const auth = s?.keys?.auth;
  if (!esEndpointPermitido(endpoint) || !P256DH.test(String(p256dh)) || !AUTH.test(String(auth))) return null;
  return { endpoint, keys: { p256dh, auth } };
};

/** Clave pública VAPID (la usa el navegador para suscribirse), o null si no está configurado. */
const clavePublica = () => {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
  return VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY ? VAPID_PUBLIC_KEY : null;
};

let configurado = null;
/** Configura web-push con las claves VAPID. Devuelve false si faltan. */
const configurar = () => {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return false;
  const firma = `${VAPID_PUBLIC_KEY}:${VAPID_PRIVATE_KEY}`;
  if (configurado !== firma) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:vyvreservas25@gmail.com", VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    configurado = firma;
  }
  return true;
};

module.exports = { esEndpointPermitido, normalizarSuscripcion, clavePublica, configurar, webpush };
