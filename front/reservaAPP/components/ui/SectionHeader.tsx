import React from "react";
import { View, Text, Pressable, StyleSheet, ViewStyle } from "react-native";
import { useThemeColor } from "../Themed";

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: ViewStyle;
}

/** Título de sección con un enlace opcional a la derecha ("Ver todo"). */
export default function SectionHeader({ title, actionLabel, onAction, style }: SectionHeaderProps) {
  const text = useThemeColor({}, "text");
  const primary = useThemeColor({}, "primary");
  return (
    <View style={[styles.row, style]}>
      <Text style={[styles.title, { color: text }]} accessibilityRole="header">
        {title}
      </Text>
      {actionLabel && onAction && (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.action, { color: primary }]}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  title: { fontSize: 17, fontWeight: "800" },
  action: { fontSize: 14, fontWeight: "700" },
});
