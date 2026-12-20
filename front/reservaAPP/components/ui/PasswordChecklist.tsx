import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "../Themed";
import { REQUISITOS_CONTRASENIA } from "@/utils/contrasenia";

/** Lista de requisitos que se van tildando mientras se escribe la contraseña. */
export default function PasswordChecklist({ valor }: { valor: string }) {
  const success = useThemeColor({}, "success");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const bg = useThemeColor({}, "surfaceElevated");
  return (
    <View style={[styles.caja, { backgroundColor: bg }]} accessibilityLabel="Requisitos de la contraseña">
      {REQUISITOS_CONTRASENIA.map((r) => {
        const ok = r.ok(valor);
        return (
          <View key={r.texto} style={styles.fila}>
            <Ionicons name={ok ? "checkmark-circle" : "ellipse-outline"} size={16} color={ok ? success : textMuted} />
            <Text style={[styles.texto, { color: ok ? text : textSecondary }]}>{r.texto}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { borderRadius: 12, padding: 12, gap: 6, marginTop: -4, marginBottom: 12 },
  fila: { flexDirection: "row", alignItems: "center", gap: 8 },
  texto: { fontSize: 13, fontWeight: "600" },
});
