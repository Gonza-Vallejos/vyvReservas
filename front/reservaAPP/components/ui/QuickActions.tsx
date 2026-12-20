import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "../Themed";

export interface QuickActionItem {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  color?: string;
}

/** Accesos rápidos en círculos con el texto abajo (4 por fila). */
export default function QuickActions({ items }: { items: QuickActionItem[] }) {
  const text = useThemeColor({}, "text");
  const primary = useThemeColor({}, "primary");

  return (
    <View style={styles.grid}>
      {items.map((it) => {
        const color = it.color || primary;
        return (
          <Pressable
            key={it.label}
            onPress={it.onPress}
            style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={it.label}
          >
            <View style={[styles.circle, { backgroundColor: `${color}1A` }]}>
              <Ionicons name={it.icon} size={24} color={color} />
            </View>
            <Text style={[styles.label, { color: text }]} numberOfLines={2}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 16 },
  item: { width: "25%", alignItems: "center", paddingHorizontal: 4 },
  circle: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  label: { fontSize: 12, fontWeight: "600", textAlign: "center", lineHeight: 15 },
});
