import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator } from "react-native";
import { useFocusEffect } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { ActionBar, Button, Card, ChipGroup, EmptyState, HeaderBand, ListRow, SearchBar } from "@/components/ui";
import type { Accion } from "@/components/ui";
import { obtenerViajesPorChofer } from "@/services/viajeServices";
import { formatTime, isTripFuture } from "@/utils/dateFormatter";
import { agruparPorDia, claveViaje, etiquetaDia, diaDe, formatPrecio } from "@/utils/fechas";

export interface ViajeChofer {
  id: number;
  origenLocalidad: string;
  destinoLocalidad: string;
  horarioSalida: string;
  fechaViaje: string;
  precio: number;
  MedioTransporte?: { nombre?: string; patente?: string; Empresa?: { nombre?: string } };
}

type Vista = "proximos" | "realizados";

interface Props {
  /** Texto chico arriba del buscador. */
  kicker: string;
  acciones: (viaje: ViajeChofer, realizado: boolean) => Accion[];
  /** Al tocar la fila (opcional). */
  onPress?: (viaje: ViajeChofer, realizado: boolean) => void;
}

/** Viajes asignados al chofer, separados en próximos y realizados y agrupados por día. */
export default function ListaViajesChofer({ kicker, acciones, onPress }: Props) {
  const { userInfo } = useAuth();
  const choferId = userInfo?.id;
  const background = useThemeColor({}, "background");
  const headerText = useThemeColor({}, "headerText");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const primary = useThemeColor({}, "primary");

  const [viajes, setViajes] = useState<ViajeChofer[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [vista, setVista] = useState<Vista>("proximos");
  const [busqueda, setBusqueda] = useState("");

  const cargar = useCallback(async () => {
    if (!choferId) return;
    try {
      setError("");
      const data = await obtenerViajesPorChofer(choferId);
      setViajes(Array.isArray(data) ? data : []);
    } catch {
      setError("No pudimos cargar tus viajes. Revisá tu conexión.");
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, [choferId]);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const esRealizado = (v: ViajeChofer) => !isTripFuture(v.fechaViaje, v.horarioSalida);

  const { proximos, realizados } = useMemo(() => {
    const p: ViajeChofer[] = [];
    const r: ViajeChofer[] = [];
    viajes.forEach((v) => (esRealizado(v) ? r : p).push(v));
    p.sort((a, b) => claveViaje(a).localeCompare(claveViaje(b)));
    r.sort((a, b) => claveViaje(b).localeCompare(claveViaje(a)));
    return { proximos: p, realizados: r };
  }, [viajes]);

  const grupos = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    const base = vista === "proximos" ? proximos : realizados;
    const filtrados = texto
      ? base.filter((v) =>
          [v.origenLocalidad, v.destinoLocalidad, v.MedioTransporte?.nombre, v.MedioTransporte?.patente].some((c) =>
            String(c ?? "").toLowerCase().includes(texto)
          )
        )
      : base;
    return agruparPorDia(filtrados, (v) => diaDe(v));
  }, [vista, proximos, realizados, busqueda]);

  const empresa = viajes[0]?.MedioTransporte?.Empresa?.nombre;

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => {
              setRefrescando(true);
              cargar();
            }}
            colors={[primary]}
            tintColor={headerText}
          />
        }
      >
        <HeaderBand>
          <Text style={[styles.kicker, { color: headerText }]}>{empresa ? `${kicker} · ${empresa}` : kicker}</Text>
          <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder="Buscar por ciudad o transporte" onHeader />
        </HeaderBand>

        <View style={styles.filtros}>
          <ChipGroup<Vista>
            value={vista}
            onChange={setVista}
            options={[
              { key: "proximos", label: "Próximos", count: proximos.length },
              { key: "realizados", label: "Realizados", count: realizados.length },
            ]}
          />
        </View>

        {cargando ? (
          <ActivityIndicator size="large" color={primary} style={{ marginTop: 48 }} />
        ) : error ? (
          <View style={styles.centro}>
            <EmptyState icon="cloud-offline-outline" title="Algo salió mal" description={error} />
            <Button
              variant="primary"
              size="md"
              onPress={() => {
                setCargando(true);
                cargar();
              }}
            >
              Reintentar
            </Button>
          </View>
        ) : grupos.length === 0 ? (
          <EmptyState
            icon="bus-outline"
            title={busqueda ? "Sin resultados" : vista === "proximos" ? "No tenés viajes próximos" : "Todavía no hiciste viajes"}
            description={
              busqueda ? "Probá con otra búsqueda." : vista === "proximos" ? "Cuando el mostrador te asigne un viaje lo vas a ver acá." : undefined
            }
          />
        ) : (
          grupos.map((g) => (
            <View key={g.dia} style={styles.grupo}>
              <Text style={[styles.dia, { color: textSecondary }]}>{etiquetaDia(g.dia)}</Text>
              {g.items.map((v) => {
                const realizado = esRealizado(v);
                return (
                  <Card key={v.id} padded={false} style={[styles.card, realizado && { opacity: 0.75 }] as any}>
                    <ListRow
                      icon="bus"
                      iconColor={realizado ? textMuted : primary}
                      title={`${v.origenLocalidad} → ${v.destinoLocalidad}`}
                      subtitle={`${formatTime(v.horarioSalida)} hs · ${v.MedioTransporte?.nombre ?? "Sin transporte"}`}
                      meta={v.MedioTransporte?.patente ? `Patente ${v.MedioTransporte.patente}` : undefined}
                      right={formatPrecio(v.precio)}
                      rightSub="por pasajero"
                      onPress={onPress ? () => onPress(v, realizado) : undefined}
                      showChevron={false}
                      last
                    />
                    <ActionBar acciones={acciones(v, realizado)} />
                  </Card>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 13, fontWeight: "600", opacity: 0.9, marginBottom: 10 },
  filtros: { paddingHorizontal: 16, paddingTop: 14 },
  grupo: { paddingHorizontal: 16, marginTop: 18, gap: 10 },
  dia: { fontSize: 13, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, marginLeft: 4 },
  card: { borderRadius: 16 },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});
