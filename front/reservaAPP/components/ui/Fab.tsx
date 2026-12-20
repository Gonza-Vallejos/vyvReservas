import React from "react";
import { Pressable, Text, StyleSheet, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "../Themed";

interface FabProps {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  style?: ViewStyle;
}

/** Botón flotante abajo a la derecha (acción principal de la pantalla). */
export default function Fab({ label, icon = "add", onPress, style }: FabProps) {
  const primary = useThemeColor({}, "primary");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label || "Agregar"}
      style={({ pressed }) => [
        styles.fab,
        { backgroundColor: primary, paddingHorizontal: label ? 20 : 0, width: label ? undefined : 58 },
        pressed && { transform: [{ scale: 0.96 }], opacity: 0.9 },
        style,
      ]}
    >
      <Ionicons name={icon} size={26} color="#FFFFFF" />
      {label && <Text style={styles.label}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    right: 18,
    bottom: 18,
    height: 58,
    borderRadius: 29,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    elevation: 6,
    shadowColor: "#0F172A",
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
  },
  label: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
});
