import React from "react";
import { View, Text, StyleSheet, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "../Themed";

interface StatTileProps {
  label: string;
  value: string | number;
  icon?: keyof typeof Ionicons.glyphMap;
  color?: string;
  style?: ViewStyle;
}

/** Número destacado con su etiqueta (para resúmenes). */
export default function StatTile({ label, value, icon, color, style }: StatTileProps) {
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");
  const c = color || primary;
  return (
    <View style={[styles.tile, style]} accessible accessibilityLabel={`${label}: ${value}`}>
      {icon && (
        <View style={[styles.icon, { backgroundColor: `${c}1A` }]}>
          <Ionicons name={icon} size={16} color={c} />
        </View>
      )}
      <Text style={[styles.value, { color: text }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={[styles.label, { color: textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, minWidth: 0 },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", marginBottom: 8 },
  value: { fontSize: 22, fontWeight: "900" },
  label: { fontSize: 12, fontWeight: "600", marginTop: 2 },
});
