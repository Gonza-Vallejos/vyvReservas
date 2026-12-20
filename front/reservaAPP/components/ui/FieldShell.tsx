import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "../Themed";
import { Layout, Radii, Spacing } from "@/constants/Spacing";

export interface FieldShellProps {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  valor?: string;
  placeholder?: string;
  error?: string;
  helper?: React.ReactNode;
  required?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  trailing?: keyof typeof Ionicons.glyphMap;
  children?: React.ReactNode;
}

/** Campo "tocable" con el mismo aspecto que InputField (selects, fecha, hora). */
export default function FieldShell({
  label,
  icon,
  valor,
  placeholder,
  error,
  helper,
  required,
  disabled,
  onPress,
  trailing = "chevron-down",
  children,
}: FieldShellProps) {
  const surface = useThemeColor({}, "surface");
  const surfaceElevated = useThemeColor({}, "surfaceElevated");
  const border = useThemeColor({}, "border");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const errorColor = useThemeColor({}, "error");

  return (
    <View style={styles.container}>
      {label && (
        <Text style={[styles.label, { color: error ? errorColor : textSecondary }]}>
          {label}
          {required && <Text style={{ color: errorColor }}> *</Text>}
        </Text>
      )}
      <Pressable
        onPress={onPress}
        disabled={disabled || !onPress}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${valor || placeholder || ""}` : valor}
        accessibilityState={{ disabled: !!disabled }}
        style={({ pressed }) => [
          styles.wrapper,
          {
            backgroundColor: disabled ? surfaceElevated : surface,
            borderColor: error ? errorColor : border,
            borderWidth: error ? 1.5 : 1,
          },
          pressed && { opacity: 0.7 },
        ]}
      >
        {icon && <Ionicons name={icon} size={20} color={textMuted} style={{ marginRight: 10 }} />}
        {children ?? (
          <Text style={[styles.valor, { color: valor ? (disabled ? textMuted : text) : textMuted }]} numberOfLines={1}>
            {valor || placeholder || "Elegir"}
          </Text>
        )}
        {!disabled && onPress && <Ionicons name={trailing} size={18} color={textMuted} />}
        {disabled && <Ionicons name="lock-closed" size={16} color={textMuted} />}
      </Pressable>
      {error ? (
        <Text style={[styles.helper, { color: errorColor, fontWeight: "600" }]}>{error}</Text>
      ) : helper ? (
        typeof helper === "string" ? <Text style={[styles.helper, { color: textMuted }]}>{helper}</Text> : helper
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: Spacing.md },
  label: { fontSize: 13, fontWeight: "600", marginBottom: 6, letterSpacing: 0.1 },
  wrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    minHeight: Layout.inputHeight,
  },
  valor: { flex: 1, fontSize: 15 },
  helper: { fontSize: 12, marginTop: 4 },
});
