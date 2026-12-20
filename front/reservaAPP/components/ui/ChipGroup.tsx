import React from "react";
import { ScrollView, Pressable, Text, StyleSheet, ViewStyle } from "react-native";
import { useThemeColor } from "../Themed";

export interface ChipOption<K extends string> {
  key: K;
  label: string;
  count?: number;
}

interface ChipGroupProps<K extends string> {
  options: ChipOption<K>[];
  value: K;
  onChange: (key: K) => void;
  style?: ViewStyle;
}

/** Filtros en forma de pastilla (desplazables en horizontal). */
export default function ChipGroup<K extends string>({ options, value, onChange, style }: ChipGroupProps<K>) {
  const primary = useThemeColor({}, "primary");
  const surface = useThemeColor({}, "surface");
  const border = useThemeColor({}, "border");
  const text = useThemeColor({}, "textSecondary");

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.row, style]}
      keyboardShouldPersistTaps="handled"
    >
      {options.map((o) => {
        const activo = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: activo }}
            style={[
              styles.chip,
              activo
                ? { backgroundColor: primary, borderColor: primary }
                : { backgroundColor: surface, borderColor: border },
            ]}
          >
            <Text style={[styles.label, { color: activo ? "#FFFFFF" : text }]}>
              {o.label}
              {o.count !== undefined ? `  ${o.count}` : ""}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 2 },
  chip: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, height: 36, justifyContent: "center" },
  label: { fontSize: 13, fontWeight: "700" },
});
