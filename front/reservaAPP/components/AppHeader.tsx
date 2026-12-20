import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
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
});
