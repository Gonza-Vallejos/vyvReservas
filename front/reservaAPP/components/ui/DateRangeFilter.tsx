import React, { useState } from "react";
import { View, Pressable, Text, StyleSheet, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useThemeColor } from "../Themed";
import { isoLocal } from "@/utils/fechas";
import { formatDate } from "@/utils/dateFormatter";

interface DateRangeFilterProps {
  desde: string | null;
  hasta: string | null;
  onChange: (rango: { desde: string | null; hasta: string | null }) => void;
}

const desdeIso = (iso: string | null) => {
  if (!iso) return new Date();
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** Dos pastillas "Desde" / "Hasta" con selector de fecha (fechas YYYY-MM-DD). */
export default function DateRangeFilter({ desde, hasta, onChange }: DateRangeFilterProps) {
  const [abierto, setAbierto] = useState<"desde" | "hasta" | null>(null);
  const primary = useThemeColor({}, "primary");
  const surface = useThemeColor({}, "surface");
  const border = useThemeColor({}, "border");
  const text = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");

  const pastilla = (campo: "desde" | "hasta", valor: string | null) => {
    const activo = !!valor;
    const etiqueta = valor ? formatDate(valor) : campo === "desde" ? "Desde" : "Hasta";
    if (Platform.OS === "web") {
      return (
        <View style={[styles.pill, { backgroundColor: surface, borderColor: activo ? primary : border }]}>
          <Ionicons name="calendar-outline" size={15} color={activo ? primary : textMuted} />
          {React.createElement("input", {
            type: "date",
            value: valor ?? "",
            "aria-label": campo === "desde" ? "Fecha desde" : "Fecha hasta",
            onChange: (e: any) => onChange({ desde, hasta, [campo]: e.target.value || null }),
            style: { border: "none", background: "transparent", color: "inherit", fontSize: 13, fontWeight: 700 },
          })}
        </View>
      );
    }
    return (
      <Pressable
        onPress={() => setAbierto(campo)}
        accessibilityRole="button"
        accessibilityLabel={campo === "desde" ? "Elegir fecha desde" : "Elegir fecha hasta"}
        style={[styles.pill, { backgroundColor: surface, borderColor: activo ? primary : border }]}
      >
        <Ionicons name="calendar-outline" size={15} color={activo ? primary : textMuted} />
        <Text style={[styles.pillText, { color: activo ? primary : text }]}>{etiqueta}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.row}>
      {pastilla("desde", desde)}
      {pastilla("hasta", hasta)}
      {(desde || hasta) && (
        <Pressable
          onPress={() => onChange({ desde: null, hasta: null })}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Quitar filtro de fechas"
          style={styles.clear}
        >
          <Ionicons name="close-circle" size={20} color={textMuted} />
        </Pressable>
      )}
      {abierto && Platform.OS !== "web" && (
        <DateTimePicker
          value={desdeIso(abierto === "desde" ? desde : hasta)}
          mode="date"
          display="default"
          onChange={(_e, fecha) => {
            const campo = abierto;
            setAbierto(null);
            if (fecha) onChange({ desde, hasta, [campo]: isoLocal(fecha) });
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 18,
    height: 36,
    paddingHorizontal: 12,
  },
  pillText: { fontSize: 13, fontWeight: "700" },
  clear: { padding: 2 },
});
