import React, { useMemo } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { Card, EmptyState, ListRow } from "@/components/ui";
import { formatTime } from "@/utils/dateFormatter";
import { agruparPorDia, claveViaje, diaDe, etiquetaDia, formatPrecio } from "@/utils/fechas";

interface Viaje {
  id: number;
  origenLocalidad: string;
  destinoLocalidad: string;
  fechaViaje: string;
  horarioSalida: string;
  precio?: number;
  MedioTransporte?: { nombre?: string };
}

const PERFILES = ["usuarioMostrador", "usuarioChofer", "usuarioEmpresa"];

export default function ViajesChofer() {
  const { isLoading, userInfo } = useAuth();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  if (!PERFILES.includes(userInfo.perfil)) return <Redirect href="/(tabs)" />;
  return <ViajesChoferContenido />;
}

function ViajesChoferContenido() {
  const { viajes, titulo } = useLocalSearchParams<{ viajes?: string; titulo?: string }>();
  const background = useThemeColor({}, "background");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");

  const grupos = useMemo(() => {
    let lista: Viaje[] = [];
    try {
      const parsed = viajes ? JSON.parse(viajes) : [];
      lista = Array.isArray(parsed) ? parsed : [];
    } catch {
      lista = [];
    }
    lista.sort((a, b) => claveViaje(a).localeCompare(claveViaje(b)));
    return agruparPorDia(lista, (v) => diaDe(v));
  }, [viajes]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: background }} contentContainerStyle={styles.contenido}>
      {!!titulo && <Text style={[styles.titulo, { color: textSecondary }]}>{titulo}</Text>}
      {grupos.length === 0 ? (
        <EmptyState icon="calendar-outline" title="Sin viajes asignados" description="No hay otros viajes ese día." />
      ) : (
        grupos.map((g) => (
          <View key={g.dia} style={{ gap: 8 }}>
            <Text style={[styles.dia, { color: textSecondary }]}>{etiquetaDia(g.dia)}</Text>
            <Card padded={false} style={styles.card}>
              {g.items.map((v, i) => (
                <ListRow
                  key={v.id ?? i}
                  icon="bus"
                  iconColor={primary}
                  title={`${v.origenLocalidad} → ${v.destinoLocalidad}`}
                  subtitle={`${formatTime(v.horarioSalida)} hs${v.MedioTransporte?.nombre ? ` · ${v.MedioTransporte.nombre}` : ""}`}
                  right={v.precio != null ? formatPrecio(v.precio) : undefined}
                  last={i === g.items.length - 1}
                />
              ))}
            </Card>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: 16, gap: 16, paddingBottom: 32, width: "100%", maxWidth: 720, alignSelf: "center" },
  titulo: { fontSize: 14, fontWeight: "600" },
  dia: { fontSize: 13, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, marginLeft: 4 },
  card: { borderRadius: 16 },
});
