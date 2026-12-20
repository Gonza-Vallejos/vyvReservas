import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "../Themed";

type IconName = keyof typeof Ionicons.glyphMap;

export interface ListRowProps {
  title: string;
  subtitle?: string;
  meta?: string;
  icon?: IconName;
  iconColor?: string;
  /** Texto o elemento a la derecha (monto, badge, etc.). */
  right?: React.ReactNode;
  rightSub?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  showChevron?: boolean;
  /** Sin borde inferior (último ítem de un grupo). */
  last?: boolean;
  accessibilityLabel?: string;
}

/** Fila de lista estilo app moderna: ícono en círculo, título, detalle y acción a la derecha. */
export default function ListRow({
  title,
  subtitle,
  meta,
  icon,
  iconColor,
  right,
  rightSub,
  onPress,
  onLongPress,
  showChevron,
  last,
  accessibilityLabel,
}: ListRowProps) {
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const border = useThemeColor({}, "borderSubtle");
  const primary = useThemeColor({}, "primary");
  const pressedBg = useThemeColor({}, "surfaceElevated");
  const color = iconColor || primary;
  const chevron = showChevron ?? Boolean(onPress);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={accessibilityLabel || [title, subtitle, meta].filter(Boolean).join(", ")}
      style={({ pressed }) => [
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border },
        pressed && { backgroundColor: pressedBg },
      ]}
    >
      {icon && (
        <View style={[styles.iconCircle, { backgroundColor: `${color}1A` }]}>
          <Ionicons name={icon} size={20} color={color} />
        </View>
      )}
      <View style={styles.body}>
        <Text style={[styles.title, { color: text }]} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={[styles.subtitle, { color: textSecondary }]} numberOfLines={2}>
            {subtitle}
          </Text>
        )}
        {!!meta && (
          <Text style={[styles.meta, { color: textMuted }]} numberOfLines={1}>
            {meta}
          </Text>
        )}
      </View>
      {(right !== undefined || rightSub) && (
        <View style={styles.right}>
          {typeof right === "string" || typeof right === "number" ? (
            <Text style={[styles.rightText, { color: text }]}>{right}</Text>
          ) : (
            right
          )}
          {!!rightSub && <Text style={[styles.rightSub, { color: textMuted }]}>{rightSub}</Text>}
        </View>
      )}
      {chevron && <Ionicons name="chevron-forward" size={18} color={textMuted} style={{ marginLeft: 4 }} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
    minHeight: 64,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: "700" },
  subtitle: { fontSize: 13, fontWeight: "500", marginTop: 2 },
  meta: { fontSize: 12, fontWeight: "500", marginTop: 2 },
  right: { alignItems: "flex-end", maxWidth: "40%" },
  rightText: { fontSize: 15, fontWeight: "800" },
  rightSub: { fontSize: 11, fontWeight: "600", marginTop: 2 },
});
