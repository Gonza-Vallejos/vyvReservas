import React, { useCallback, useMemo } from "react";
import { Linking, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../context/AuthContext";
import { useAsyncData } from "@/hooks/useAsyncData";
import { useThemeColor } from "@/components/Themed";
import ScreenContainer from "@/components/ui/ScreenContainer";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import MapaWebView from "@/components/maps/MapaWebView";
import { ParadaMapa } from "@/components/maps/leafletHtml";
import { obtenerRecorrido } from "@/services/viajeServices";

type PasajeroParada = { id: number; nombre: string; apellido: string; asiento?: number | null; reservaId: number };
type Parada = {
  orden: number;
  tipo: "subida" | "bajada";
  lat: number;
  lng: number;
  aproximado: boolean;
  direccion: string;
  pasajeros: PasajeroParada[];
};
type Recorrido = {
  viaje: { id: number; origenLocalidad: string; destinoLocalidad: string; fechaViaje: string; horarioSalida: string };
  paradas: Parada[];
  sinUbicacion: (PasajeroParada & { tipo: string; direccion: string })[];
  trazado: { coordenadas: [number, number][] };
  distanciaKm: number | null;
  duracionMin: number | null;
  optimizacion: "openrouteservice" | "aproximado" | "directo";
  enlacesGoogleMaps: string[];
};

const PERFILES_PERMITIDOS = ["usuarioChofer", "usuarioEmpresa", "usuarioMostrador", "usuarioAdministrador"];
const nombreDe = (p: PasajeroParada) => `${p.nombre} ${p.apellido}${p.asiento ? ` (asiento ${p.asiento})` : ""}`;

/** Recorrido del viaje: en qué orden levantar y dejar a cada pasajero, con el mapa. */
export default function RecorridoViaje() {
  const { id, origen, destino } = useLocalSearchParams<{ id: string; origen?: string; destino?: string }>();
  const { isLoading, userInfo } = useAuth();
  const { height } = useWindowDimensions();

  const text = useThemeColor({}, "text");
  const textMuted = useThemeColor({}, "textMuted");
  const border = useThemeColor({}, "border");
  const surfaceElevated = useThemeColor({}, "surfaceElevated");

  const cargar = useCallback(async () => (await obtenerRecorrido(Number(id))) as Recorrido, [id]);
  const { data, loading, error, refetch } = useAsyncData<Recorrido>({ fetchFn: cargar, dependencies: [id] });

  const config = useMemo(() => {
    if (!data) return null;
    const paradas: ParadaMapa[] = data.paradas.map((p) => ({
      orden: p.orden,
      tipo: p.tipo,
      lat: p.lat,
      lng: p.lng,
      aproximado: p.aproximado,
      etiqueta: `${p.pasajeros.map(nombreDe).join(", ")} · ${p.direccion}`,
    }));
    const linea = (data.trazado?.coordenadas || []).map(([lng, lat]) => [lat, lng] as [number, number]);
    return { modo: "recorrido" as const, paradas, linea };
  }, [data]);

  if (!isLoading && !PERFILES_PERMITIDOS.includes(String(userInfo?.perfil))) {
    return <Redirect href="/(tabs)" />;
  }

  const titulo = `${data?.viaje.origenLocalidad || origen || ""} → ${data?.viaje.destinoLocalidad || destino || ""}`;
  const subidas = data?.paradas.filter((p) => p.tipo === "subida") || [];
  const bajadas = data?.paradas.filter((p) => p.tipo === "bajada") || [];

  const Lista = ({ paradas, color }: { paradas: Parada[]; color: string }) => (
    <View style={styles.lista}>
      {paradas.map((p) => (
        <View key={`${p.tipo}-${p.orden}`} style={styles.parada}>
          <View style={[styles.pin, { backgroundColor: color }, p.aproximado && styles.pinAprox]}>
            <Text style={styles.pinTexto}>{p.orden}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.paradaNombres, { color: text }]}>{p.pasajeros.map(nombreDe).join(", ")}</Text>
            <Text style={[styles.paradaDireccion, { color: textMuted }]}>{p.direccion}</Text>
          </View>
        </View>
      ))}
    </View>
  );

  return (
    <ScreenContainer loading={loading || isLoading} error={error} onRetry={refetch} scrollEnabled={false}>
      <View style={[styles.cabecera, { borderBottomColor: border }]}>
        <Text style={[styles.titulo, { color: text }]}>{titulo}</Text>
        {data && (
          <Text style={[styles.subtitulo, { color: textMuted }]}>
            {data.viaje.fechaViaje} · {String(data.viaje.horarioSalida || "").slice(0, 5)} hs
            {data.distanciaKm != null ? ` · ${data.distanciaKm} km · ~${data.duracionMin} min` : ""}
          </Text>
        )}
      </View>

      {data && data.paradas.length === 0 ? (
        <EmptyState icon="people-outline" title="Sin pasajeros" description="Este viaje todavía no tiene pasajeros con reserva." />
      ) : (
        data &&
        config && (
          <View style={{ flex: 1 }}>
            <View style={{ height: Math.round(height * 0.42) }}>
              <MapaWebView config={config} />
            </View>

            <ScrollView contentContainerStyle={styles.contenido}>
              {data.enlacesGoogleMaps.map((url, i) => (
                <Button
                  key={url}
                  icon="navigate"
                  onPress={() => Linking.openURL(url).catch(() => {})}
                  style={{ marginBottom: 8 }}
                >
                  {data.enlacesGoogleMaps.length > 1 ? `Navegar en Google Maps (parte ${i + 1})` : "Navegar en Google Maps"}
                </Button>
              ))}

              {data.optimizacion === "aproximado" && (
                <Text style={[styles.nota, { backgroundColor: surfaceElevated, color: textMuted }]}>
                  Orden calculado en forma aproximada (por distancia).
                </Text>
              )}
              {data.paradas.some((p) => p.aproximado) && (
                <Text style={[styles.nota, { backgroundColor: surfaceElevated, color: textMuted }]}>
                  Las paradas con borde punteado se ubicaron por el texto de la dirección: pueden no ser exactas.
                </Text>
              )}

              <View style={styles.grupo}>
                <Ionicons name="arrow-up-circle" size={18} color="#16a34a" />
                <Text style={[styles.grupoTitulo, { color: text }]}>Subidas en {data.viaje.origenLocalidad}</Text>
              </View>
              <Lista paradas={subidas} color="#16a34a" />

              <View style={styles.grupo}>
                <Ionicons name="flag" size={18} color="#dc2626" />
                <Text style={[styles.grupoTitulo, { color: text }]}>Bajadas en {data.viaje.destinoLocalidad}</Text>
              </View>
              <Lista paradas={bajadas} color="#dc2626" />

              {data.sinUbicacion.length > 0 && (
                <View style={[styles.aviso]}>
                  <Text style={styles.avisoTitulo}>No se pudo ubicar:</Text>
                  {data.sinUbicacion.map((s) => (
                    <Text key={`${s.id}-${s.tipo}`} style={styles.avisoTexto}>
                      • {nombreDe(s)}: {s.tipo} en "{s.direccion}"
                    </Text>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        )
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  cabecera: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  titulo: { fontSize: 18, fontWeight: "800" },
  subtitulo: { fontSize: 13, fontWeight: "600", marginTop: 2 },
  contenido: { padding: 16, paddingBottom: 40 },
  nota: { fontSize: 12, padding: 10, borderRadius: 10, marginBottom: 8, overflow: "hidden" },
  grupo: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, marginBottom: 8 },
  grupoTitulo: { fontSize: 15, fontWeight: "800" },
  lista: { gap: 10 },
  parada: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  pin: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff" },
  pinAprox: { borderStyle: "dashed", borderColor: "#0f172a" },
  pinTexto: { color: "#fff", fontWeight: "800", fontSize: 12 },
  paradaNombres: { fontSize: 14, fontWeight: "700" },
  paradaDireccion: { fontSize: 12, marginTop: 1 },
  aviso: { marginTop: 16, padding: 12, borderRadius: 10, backgroundColor: "#fef3c7" },
  avisoTitulo: { fontWeight: "800", color: "#92400e", marginBottom: 4 },
  avisoTexto: { color: "#92400e", fontSize: 13 },
});
