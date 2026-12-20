import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import apiClient, { datos } from "./apiClient";
import Storage from "../utils/storage";

/**
 * Notificaciones push (por ahora solo en la app de Android/iOS; en la web no hace nada).
 *
 * Flujo: después de iniciar sesión se pide permiso, se obtiene el token de Expo y se
 * registra en el backend. Al cerrar sesión se quita, así el teléfono deja de recibir avisos.
 */

const PUSH_TOKEN_KEY = "pushToken";
const pushDisponible = Platform.OS !== "web";

export type Notificacion = {
  id: number;
  tipo: string;
  titulo: string;
  mensaje: string;
  reservaId: number | null;
  leida: boolean;
  createdAt: string;
};

// Con la app abierta, el aviso también se muestra arriba (si no, solo llega con la app cerrada).
if (pushDisponible) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/* --------- Aviso interno para que la campanita se actualice --------- */
type Oyente = () => void;
const oyentes = new Set<Oyente>();
export const alCambiarNotificaciones = (fn: Oyente) => {
  oyentes.add(fn);
  return () => { oyentes.delete(fn); };
};
export const avisarCambioNotificaciones = () => oyentes.forEach((fn) => fn());

/* ------------------------------ Push ------------------------------ */

/**
 * Pide permiso, obtiene el token y lo registra en el backend para el usuario de la sesión.
 * No lanza errores: si algo falla, la app sigue funcionando sin push.
 */
export async function registrarPush(): Promise<void> {
  if (!pushDisponible || !Device.isDevice) return; // emuladores sin Google Play no reciben push
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "Reservas y viajes",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#2563EB",
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") {
      ({ status } = await Notifications.requestPermissionsAsync());
    }
    if (status !== "granted") return;

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });

    await apiClient.post("/notificaciones/dispositivos", { token, plataforma: Platform.OS });
    await Storage.setItem(PUSH_TOKEN_KEY, token);
  } catch (error) {
    if (__DEV__) console.warn("No se pudo registrar el push:", error);
  }
}

/** Deja de recibir push en este teléfono. Llamar ANTES de borrar el token de sesión. */
export async function quitarPush(): Promise<void> {
  if (!pushDisponible) return;
  const token = await Storage.getItem(PUSH_TOKEN_KEY);
  if (!token) return;
  try {
    await apiClient.delete("/notificaciones/dispositivos", { data: { token }, timeout: 5000 });
  } catch {
    // Sin conexión o cuenta eliminada: el backend lo limpia igual cuando Expo avise que no sirve.
  }
  await Storage.removeItem(PUSH_TOKEN_KEY);
}

/* --------------------------- Historial --------------------------- */

export const listarNotificaciones = async (): Promise<Notificacion[]> =>
  datos<Notificacion[]>(await apiClient.get("/notificaciones", { params: { limit: 50 } })) || [];

export const contarNoLeidas = async (): Promise<number> =>
  datos<{ cantidad: number }>(await apiClient.get("/notificaciones/no-leidas"))?.cantidad ?? 0;

export const marcarLeida = async (id: number) => {
  await apiClient.patch(`/notificaciones/${id}`, { leida: true });
  avisarCambioNotificaciones();
};

export const marcarTodasLeidas = async () => {
  await apiClient.patch("/notificaciones", { leida: true });
  avisarCambioNotificaciones();
};
