import React, { useCallback, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator } from "react-native";
import { useFocusEffect } from "expo-router";
import { useThemeColor } from "../Themed";
import { Button, Card, ChipGroup, DateRangeFilter, EmptyState, SearchBar } from "@/components/ui";

export interface OrdenReporte<T> {
  key: string;
  label: string;
  comparar: (a: T, b: T) => number;
}

interface Props<T> {
  /** Trae la lista (ya adaptada). */
  cargar: () => Promise<T[]>;
  clave: (item: T) => string | number;
  /** Textos en los que busca el buscador. */
  textos: (item: T) => unknown[];
  placeholder?: string;
  /** Día (YYYY-MM-DD) del ítem: si está, se muestra el filtro de fechas. */
  dia?: (item: T) => string;
  ordenes?: OrdenReporte<T>[];
  /** Tarjeta de resumen, calculada sobre los ítems filtrados. */
  resumen?: (items: T[]) => React.ReactNode;
  render: (item: T, indice: number) => React.ReactNode;
  vacio: { icono: React.ComponentProps<typeof EmptyState>["icon"]; titulo: string; descripcion?: string };
  /** Nota al pie (p. ej. de dónde salen los montos). */
  nota?: string;
}

/** Pantalla base de un reporte: buscador, fechas, orden, resumen y lista, con recarga. */
export default function ReporteBase<T>({
  cargar,
  clave,
  textos,
  placeholder = "Buscar",
  dia,
  ordenes,
  resumen,
  render,
  vacio,
  nota,
}: Props<T>) {
  const background = useThemeColor({}, "background");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");

  const [items, setItems] = useState<T[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [rango, setRango] = useState<{ desde: string | null; hasta: string | null }>({ desde: null, hasta: null });
  const [orden, setOrden] = useState<string>(ordenes?.[0]?.key ?? "");

  // En una ref: aunque la pantalla pase una función nueva en cada render, no se recarga en bucle.
  const cargarRef = useRef(cargar);
  cargarRef.current = cargar;

  const traer = useCallback(async () => {
    try {
      setError("");
      const data = await cargarRef.current();
      setItems(Array.isArray(data) ? data : []);
    } catch {
      setError("No pudimos cargar el reporte. Revisá tu conexión.");
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      traer();
    }, [traer])
  );

  const visibles = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    const lista = items.filter((it) => {
      if (dia && (rango.desde || rango.hasta)) {
        const d = dia(it);
        if (!d) return false;
        if (rango.desde && d < rango.desde) return false;
        if (rango.hasta && d > rango.hasta) return false;
      }
      return !t || textos(it).some((c) => String(c ?? "").toLowerCase().includes(t));
    });
    const o = ordenes?.find((x) => x.key === orden);
    return o ? [...lista].sort(o.comparar) : lista;
  }, [items, busqueda, rango, orden, ordenes, dia, textos]);

  const filtrando = !!busqueda || !!rango.desde || !!rango.hasta;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: background }}
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refrescando}
          onRefresh={() => {
            setRefrescando(true);
            traer();
          }}
          colors={[primary]}
          tintColor={primary}
        />
      }
    >
      <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder={placeholder} />
      {!!dia && <DateRangeFilter desde={rango.desde} hasta={rango.hasta} onChange={setRango} />}
      {!!ordenes && ordenes.length > 1 && (
        <ChipGroup value={orden} onChange={setOrden} options={ordenes.map((o) => ({ key: o.key, label: o.label }))} />
      )}

      {cargando ? (
        <ActivityIndicator size="large" color={primary} style={{ marginTop: 40 }} />
      ) : error ? (
        <View style={styles.centro}>
          <EmptyState icon="cloud-offline-outline" title="Algo salió mal" description={error} />
          <Button
            variant="primary"
            size="md"
            onPress={() => {
              setCargando(true);
              traer();
            }}
          >
            Reintentar
          </Button>
        </View>
      ) : (
        <>
          {!!resumen && items.length > 0 && <Card style={styles.resumen}>{resumen(visibles)}</Card>}
          {visibles.length === 0 ? (
            <EmptyState
              icon={filtrando ? "search-outline" : vacio.icono}
              title={filtrando ? "Sin resultados" : vacio.titulo}
              description={filtrando ? "Probá con otra búsqueda o quitá el filtro de fechas." : vacio.descripcion}
            />
          ) : (
            <View style={{ gap: 10 }}>
              {visibles.map((it, i) => (
                <React.Fragment key={clave(it)}>{render(it, i)}</React.Fragment>
              ))}
            </View>
          )}
          {!!nota && <Text style={[styles.nota, { color: textSecondary }]}>{nota}</Text>}
        </>
      )}
    </ScrollView>
  );
}

/** Fila de números del resumen de un reporte. */
export function ResumenFila({ datos }: { datos: { etiqueta: string; valor: string }[] }) {
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  return (
    <View style={styles.fila}>
      {datos.map((d) => (
        <View key={d.etiqueta} style={{ flex: 1 }}>
          <Text style={[styles.valor, { color: text }]} numberOfLines={1} adjustsFontSizeToFit>
            {d.valor}
          </Text>
          <Text style={[styles.etiqueta, { color: textSecondary }]}>{d.etiqueta}</Text>
        </View>
      ))}
    </View>
  );
}

export const NOTA_PAGOS = "Los montos salen de los pagos aprobados online; los cobros en efectivo del mostrador no se incluyen.";

const styles = StyleSheet.create({
  contenido: { padding: 16, gap: 12, paddingBottom: 40, width: "100%", maxWidth: 820, alignSelf: "center" },
  resumen: { borderRadius: 18 },
  fila: { flexDirection: "row", gap: 12 },
  valor: { fontSize: 20, fontWeight: "800" },
  etiqueta: { fontSize: 12, fontWeight: "600", marginTop: 2 },
  nota: { fontSize: 12, lineHeight: 17, textAlign: "center", marginTop: 4 },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});
