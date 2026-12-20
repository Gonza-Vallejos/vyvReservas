import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import { useAuth } from "../context/AuthContext";
import { avisarCambioNotificaciones, marcarLeida } from "../services/notificacionService";

const esCliente = (u: any) => u?.perfil === "usuarioCliente" || Number(u?.perfil_id) === 2;

/**
 * Escucha las notificaciones push:
 *  - Al llegar una con la app abierta, actualiza la campanita.
 *  - Al tocarla (también si abrió la app), lleva a la reserva o al historial.
 */
function Listener() {
  const router = useRouter();
  const { isLoggedIn, isLoading, userInfo } = useAuth();
  const respuesta = Notifications.useLastNotificationResponse();
  const atendida = useRef<string | null>(null);

  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener(() => avisarCambioNotificaciones());
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (isLoading || !isLoggedIn || !respuesta) return;
    if (respuesta.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = respuesta.notification.request.identifier;
    if (atendida.current === id) return;
    atendida.current = id;

    const data = (respuesta.notification.request.content.data || {}) as {
      reservaId?: number;
      notificacionId?: number;
    };
    if (data.notificacionId) marcarLeida(Number(data.notificacionId)).catch(() => {});

    if (data.reservaId && esCliente(userInfo)) {
      router.push({ pathname: "/pantallas/confirmarReserva", params: { reservaId: String(data.reservaId) } });
    } else {
      router.push("/pantallas/notificaciones");
    }
  }, [respuesta, isLoading, isLoggedIn, userInfo, router]);

  return null;
}

export default function NotificacionesListener() {
  return Platform.OS === "web" ? null : <Listener />;
}
