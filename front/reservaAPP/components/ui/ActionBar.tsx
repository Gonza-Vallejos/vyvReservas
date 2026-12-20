import React from "react";
import { View, Pressable, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "../Themed";

export interface Accion {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  peligro?: boolean;
}

/** Fila de acciones compactas al pie de una tarjeta (Ver, Editar, Eliminar...). */
export default function ActionBar({ acciones }: { acciones: Accion[] }) {
  const primary = useThemeColor({}, "primary");
  const error = useThemeColor({}, "error");
  const border = useThemeColor({}, "borderSubtle");
  const pressedBg = useThemeColor({}, "surfaceElevated");
  return (
    <View style={[styles.bar, { borderTopColor: border }]}>
      {acciones.map((a) => {
        const color = a.peligro ? error : primary;
        return (
          <Pressable
            key={a.label}
            onPress={a.onPress}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            style={({ pressed }) => [styles.btn, pressed && { backgroundColor: pressedBg }]}
          >
            <Ionicons name={a.icon} size={18} color={color} />
            <Text style={[styles.label, { color }]} numberOfLines={1}>
              {a.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
  btn: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 10, gap: 3, minHeight: 52 },
  label: { fontSize: 12, fontWeight: "700" },
});
