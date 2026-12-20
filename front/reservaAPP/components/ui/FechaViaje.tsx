import React from "react";
import { View, Text, StyleSheet, ViewStyle } from "react-native";
import { useThemeColor } from "../Themed";
import { partesDia } from "@/utils/fechas";

export type TonoFecha = "primary" | "success" | "warning" | "muted";

/** Bloque de fecha estilo calendario: día de la semana, número grande y mes. */
export default function FechaViaje({
  fecha,
  tono = "primary",
  style,
}: {
  fecha?: string | null;
  tono?: TonoFecha;
  style?: ViewStyle;
}) {
  const colores = {
    primary: useThemeColor({}, "primary"),
    success: useThemeColor({}, "success"),
    warning: useThemeColor({}, "warning"),
    muted: useThemeColor({}, "textMuted"),
  };
  const color = colores[tono];
  const partes = partesDia(String(fecha ?? ""));

  return (
    <View
      style={[styles.caja, { backgroundColor: `${color}14`, borderColor: `${color}40` }, style]}
      accessibilityLabel={partes ? `${partes.dia} ${partes.numero} ${partes.mes}` : "Sin fecha"}
    >
      {partes ? (
        <>
          <Text style={[styles.dia, { color }]}>{partes.dia}</Text>
          <Text style={[styles.numero, { color }]}>{partes.numero}</Text>
          <Text style={[styles.mes, { color }]}>{partes.mes}</Text>
        </>
      ) : (
        <Text style={[styles.dia, { color }]}>—</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: {
    width: 58,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dia: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5 },
  numero: { fontSize: 24, fontWeight: "900", lineHeight: 28 },
  mes: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5 },
});
