import { notificacionService } from './api';

/**
 * Notificaciones push en el navegador (Web Push).
 *
 * - Android / computadora: funcionan en el navegador y en la web instalada.
 * - iPhone / iPad: solo con la web agregada a la pantalla de inicio (iOS 16.4 o más nuevo).
 * El permiso solo se pide cuando la persona toca "Activar" (los navegadores lo exigen).
 */

export const EVENTO_CAMBIO = 'vyv:notificaciones-cambio';
export const avisarCambio = () => window.dispatchEvent(new Event(EVENTO_CAMBIO));

const soportaPush = () =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

export const esIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const estaInstalada = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

/** Registra el service worker (sw.js). Se llama una vez al cargar la web. */
export const registrarServiceWorker = async () => {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
};

const suscripcionActual = async () => {
  if (!soportaPush()) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return reg ? reg.pushManager.getSubscription() : null;
};

/**
 * Estado para mostrar en pantalla:
 *  'no-soportado' | 'instalar-ios' | 'bloqueado' | 'activado' | 'desactivado'
 */
export const estadoPush = async () => {
  if (esIOS() && !estaInstalada()) return 'instalar-ios';
  if (!soportaPush()) return 'no-soportado';
  if (Notification.permission === 'denied') return 'bloqueado';
  if (Notification.permission === 'granted' && (await suscripcionActual())) return 'activado';
  return 'desactivado';
};

const claveABytes = (base64url) => {
  const relleno = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + relleno).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
};

const mismaClave = (suscripcion, clave) => {
  const actual = suscripcion?.options?.applicationServerKey;
  if (!actual) return false;
  const a = new Uint8Array(actual);
  return a.length === clave.length && a.every((b, i) => b === clave[i]);
};

/** Suscribe este navegador y lo registra para el usuario de la sesión. */
const suscribir = async () => {
  const { data } = await notificacionService.claveWeb();
  const clave = claveABytes(data?.data?.clavePublica || '');
  const reg = (await navigator.serviceWorker.getRegistration('/')) || (await registrarServiceWorker());
  if (!reg) throw new Error('No se pudo preparar el navegador para recibir notificaciones.');
  await navigator.serviceWorker.ready;

  let suscripcion = await reg.pushManager.getSubscription();
  // Si el servidor cambió sus claves, la suscripción vieja ya no sirve.
  if (suscripcion && !mismaClave(suscripcion, clave)) {
    await suscripcion.unsubscribe().catch(() => {});
    suscripcion = null;
  }
  if (!suscripcion) {
    suscripcion = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
  }
  await notificacionService.registrarNavegador(suscripcion.toJSON());
};

/** Lo llama el botón "Activar notificaciones" (tiene que ser un toque del usuario). */
export const activarPush = async () => {
  if (!soportaPush()) throw new Error('Este navegador no permite notificaciones.');
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') {
    throw new Error(permiso === 'denied'
      ? 'Bloqueaste las notificaciones. Podés habilitarlas desde la configuración del navegador.'
      : 'No se activaron las notificaciones.');
  }
  await suscribir();
};

/**
 * Al iniciar sesión: si el navegador ya tenía permiso, lo registra (o lo pasa) a esta
 * cuenta sin preguntar nada. No hace nada si nunca se activó.
 */
export const sincronizarPush = async () => {
  try {
    if (!soportaPush() || Notification.permission !== 'granted') return;
    if (esIOS() && !estaInstalada()) return;
    await suscribir();
  } catch {
    // Sin push la web funciona igual.
  }
};

/** Deja de recibir avisos en este navegador. Llamar ANTES de cerrar la sesión. */
export const desactivarPush = async () => {
  try {
    const suscripcion = await suscripcionActual();
    if (!suscripcion) return;
    await notificacionService.quitarNavegador(suscripcion.endpoint).catch(() => {});
    await suscripcion.unsubscribe().catch(() => {});
  } catch {
    // Mejor esfuerzo.
  }
};
