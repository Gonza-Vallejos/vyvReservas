import React, { useCallback, useEffect, useState } from "react";
import { View, Text, Pressable, StyleSheet, Platform, AppState } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { alCambiarNotificaciones, contarNoLeidas } from "../services/notificacionService";
import { useAuth } from "../context/AuthContext";
import { useThemeColor } from "./Themed";
import BackButton from "./BackButton";

const iniciales = (nombre?: string, apellido?: string, usuario?: string) => {
  const a = (nombre || usuario || "").trim().charAt(0);
  const b = (apellido || "").trim().charAt(0);
  return (a + b).toUpperCase() || "?";
};

/** Encabezado de la app: color plano, título a la izquierda y acceso al perfil. */
export default function AppHeader({ title, showBack, saludo }: { title: string; showBack?: boolean; saludo?: boolean }) {
  const { userInfo } = useAuth();
  const router = useRouter();
  const header = useThemeColor({}, "header");
  const headerText = useThemeColor({}, "headerText");

  const noLeidas = useNoLeidas(!!userInfo, title);

  const nombre = userInfo?.nombre || userInfo?.usuario;
  const titulo = saludo ? `Hola, ${nombre ? String(nombre).split(" ")[0] : "bienvenido"}` : title;

  return (
    <View style={[styles.bar, { backgroundColor: header }]}>
      {showBack && (
        <View style={styles.back}>
          <BackButton />
        </View>
      )}
      <Text
        style={[styles.title, { color: headerText }, saludo && styles.saludo]}
        numberOfLines={1}
        accessibilityRole="header"
        allowFontScaling
      >
        {titulo}
      </Text>
      {Platform.OS !== "web" && userInfo && (
        <Pressable
          onPress={() => router.push("/pantallas/notificaciones")}
          style={({ pressed }) => [styles.campana, pressed && { opacity: 0.7 }]}
          accessibilityLabel={noLeidas > 0 ? `Notificaciones, ${noLeidas} sin leer` : "Notificaciones"}
          accessibilityRole="button"
          hitSlop={8}
        >
          <Ionicons name={noLeidas > 0 ? "notifications" : "notifications-outline"} size={24} color={headerText} />
          {noLeidas > 0 && (
            <View style={styles.globito}>
              <Text style={styles.globitoTexto}>{noLeidas > 9 ? "9+" : noLeidas}</Text>
            </View>
          )}
        </Pressable>
      )}
      <Pressable
        onPress={() => router.push("/perfil")}
        style={({ pressed }) => [styles.avatar, pressed && { opacity: 0.7 }]}
        accessibilityLabel="Ir a mi perfil"
        accessibilityRole="button"
        hitSlop={8}
      >
        <Text style={[styles.avatarText, { color: header }]}>
          {iniciales(userInfo?.nombre, userInfo?.apellido, userInfo?.usuario)}
        </Text>
      </Pressable>
    </View>
  );
}

/** Cantidad de avisos sin leer: al cambiar de pantalla, al volver a la app y al llegar uno. */
function useNoLeidas(activo: boolean, pantalla: string) {
  const [cantidad, setCantidad] = useState(0);
  const actualizar = useCallback(() => {
    if (!activo || Platform.OS === "web") return;
    contarNoLeidas().then(setCantidad).catch(() => {});
  }, [activo]);

  useEffect(() => { actualizar(); }, [actualizar, pantalla]);
  useEffect(() => alCambiarNotificaciones(actualizar), [actualizar]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (estado) => { if (estado === "active") actualizar(); });
    return () => sub.remove();
  }, [actualizar]);
  useEffect(() => { if (!activo) setCantidad(0); }, [activo]);
  return cantidad;
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 58,
    gap: 8,
  },
  back: { marginRight: 4, minWidth: 32, minHeight: 44, justifyContent: "center" },
  title: { flex: 1, fontSize: 19, fontWeight: "800", letterSpacing: 0.2 },
  saludo: { fontSize: 21 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 14, fontWeight: "900" },
  campana: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  globito: {
    position: "absolute",
    top: 2,
    right: 0,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
  },
  globitoTexto: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
});
