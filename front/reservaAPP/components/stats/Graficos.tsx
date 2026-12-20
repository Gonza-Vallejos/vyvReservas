import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { useThemeColor } from "../Themed";

export interface Punto {
  clave: string;
  etiqueta: string;
  valor: number;
}

/**
 * Columnas verticales de una sola serie (sin leyenda). Tocar una columna muestra su valor;
 * por defecto queda marcada la última (el período actual).
 */
export function Columnas({
  datos,
  formato,
  alto = 150,
  vacio = "Sin datos en este período",
}: {
  datos: Punto[];
  formato: (n: number) => string;
  alto?: number;
  vacio?: string;
}) {
  const primary = useThemeColor({}, "primary");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const grid = useThemeColor({}, "borderSubtle");
  const [elegida, setElegida] = useState<string | null>(null);

  const max = Math.max(0, ...datos.map((d) => d.valor));
  const activa = datos.find((d) => d.clave === elegida) ?? datos[datos.length - 1];

  if (!datos.length || max === 0) {
    return <Text style={[styles.vacio, { color: textSecondary }]}>{vacio}</Text>;
  }

  return (
    <View accessibilityRole="summary" accessibilityLabel={datos.map((d) => `${d.etiqueta}: ${formato(d.valor)}`).join(", ")}>
      {activa && (
        <View style={styles.lectura}>
          <Text style={[styles.lecturaValor, { color: text }]}>{formato(activa.valor)}</Text>
          <Text style={[styles.lecturaEtiqueta, { color: textSecondary }]}>{activa.etiqueta}</Text>
        </View>
      )}
      <View style={[styles.area, { height: alto, borderBottomColor: grid }]}>
        {datos.map((d) => {
          const h = d.valor > 0 ? Math.max(3, (d.valor / max) * alto) : 0;
          const esActiva = d.clave === activa?.clave;
          return (
            <Pressable
              key={d.clave}
              style={styles.columna}
              onPress={() => setElegida(d.clave)}
              accessibilityRole="button"
              accessibilityLabel={`${d.etiqueta}: ${formato(d.valor)}`}
            >
              <View
                style={{
                  height: h,
                  width: "62%",
                  maxWidth: 34,
                  backgroundColor: primary,
                  opacity: esActiva ? 1 : 0.38,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.ejeX}>
        {datos.map((d) => (
          <Text
            key={d.clave}
            style={[styles.ejeTexto, { color: d.clave === activa?.clave ? text : textSecondary }]}
            numberOfLines={1}
          >
            {d.etiqueta.split(" ")[0]}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Ranking con barras horizontales finas: etiqueta, valor y barra proporcional. */
export function Ranking({
  filas,
  formato,
  vacio = "Sin datos en este período",
}: {
  filas: { clave: string; etiqueta: string; detalle?: string; valor: number }[];
  formato: (n: number) => string;
  vacio?: string;
}) {
  const primary = useThemeColor({}, "primary");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const pista = useThemeColor({}, "surfaceElevated");
  const max = Math.max(0, ...filas.map((f) => f.valor));

  if (!filas.length || max === 0) {
    return <Text style={[styles.vacio, { color: textSecondary }]}>{vacio}</Text>;
  }

  return (
    <View style={{ gap: 14 }}>
      {filas.map((f) => (
        <View key={f.clave} accessible accessibilityLabel={`${f.etiqueta}: ${formato(f.valor)}`}>
          <View style={styles.rankCabecera}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rankEtiqueta, { color: text }]} numberOfLines={1}>
                {f.etiqueta}
              </Text>
              {!!f.detalle && (
                <Text style={[styles.rankDetalle, { color: textSecondary }]} numberOfLines={1}>
                  {f.detalle}
                </Text>
              )}
            </View>
            <Text style={[styles.rankValor, { color: text }]}>{formato(f.valor)}</Text>
          </View>
          <View style={[styles.pista, { backgroundColor: pista }]}>
            <View style={[styles.barra, { width: `${Math.max(2, (f.valor / max) * 100)}%`, backgroundColor: primary }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Medidor de un porcentaje (0–100) con su texto. */
export function Medidor({ porcentaje, color }: { porcentaje: number; color?: string }) {
  const primary = useThemeColor({}, "primary");
  const pista = useThemeColor({}, "surfaceElevated");
  const p = Math.max(0, Math.min(100, porcentaje));
  return (
    <View style={[styles.pista, { backgroundColor: pista, height: 10, borderRadius: 5 }]}>
      <View style={[styles.barra, { width: `${p}%`, backgroundColor: color ?? primary, height: 10, borderRadius: 5 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  vacio: { fontSize: 14, textAlign: "center", paddingVertical: 24 },
  lectura: { marginBottom: 12 },
  lecturaValor: { fontSize: 22, fontWeight: "800" },
  lecturaEtiqueta: { fontSize: 13, fontWeight: "600", marginTop: 2 },
  area: { flexDirection: "row", alignItems: "flex-end", borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
  columna: { flex: 1, height: "100%", alignItems: "center", justifyContent: "flex-end" },
  ejeX: { flexDirection: "row", gap: 2, marginTop: 6 },
  ejeTexto: { flex: 1, textAlign: "center", fontSize: 11, fontWeight: "600", textTransform: "capitalize" },
  rankCabecera: { flexDirection: "row", alignItems: "flex-end", gap: 10, marginBottom: 6 },
  rankEtiqueta: { fontSize: 14, fontWeight: "700" },
  rankDetalle: { fontSize: 12, marginTop: 1 },
  rankValor: { fontSize: 14, fontWeight: "800" },
  pista: { height: 8, borderRadius: 4, overflow: "hidden" },
  barra: { height: 8, borderRadius: 4 },
});
