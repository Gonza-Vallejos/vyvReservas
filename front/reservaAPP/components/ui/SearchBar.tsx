import React from "react";
import { View, TextInput, Pressable, StyleSheet, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "../Themed";

interface SearchBarProps {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  style?: ViewStyle;
  /** Sobre la franja azul: fondo blanco sin borde. */
  onHeader?: boolean;
}

/** Buscador redondeado con ícono y botón para borrar. */
export default function SearchBar({ value, onChangeText, placeholder = "Buscar", style, onHeader }: SearchBarProps) {
  const surface = useThemeColor({}, "surface");
  const border = useThemeColor({}, "border");
  const text = useThemeColor({}, "text");
  const textMuted = useThemeColor({}, "textMuted");

  return (
    <View
      style={[
        styles.box,
        { backgroundColor: surface, borderColor: onHeader ? "transparent" : border },
        style,
      ]}
    >
      <Ionicons name="search" size={18} color={textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={textMuted}
        style={[styles.input, { color: text }]}
        returnKeyType="search"
        autoCorrect={false}
        accessibilityLabel={placeholder}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText("")} hitSlop={10} accessibilityLabel="Borrar búsqueda">
          <Ionicons name="close-circle" size={18} color={textMuted} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 14,
    height: 46,
  },
  input: { flex: 1, fontSize: 15, fontWeight: "500", paddingVertical: 0 },
});
