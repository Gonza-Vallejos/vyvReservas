import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Linking, Pressable } from "react-native";
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { Badge, Button, Card, ChipGroup, EmptyState, HeaderBand, SearchBar, StatTile } from "@/components/ui";
import { listarPasajeroPorViaje } from "@/services/reservaService";

interface Pasajero {
  id: number;
  nombre: string;
  apellido: string;
  dni: number | string;
  ubicacionOrigen?: string;
  ubicacionDestino?: string;
  pagado?: boolean;
}

type Filtro = "todos" | "sinPagar" | "pagados";

const PERFILES = ["usuarioChofer", "usuarioEmpresa", "usuarioMostrador"];

export default function ChoferListaPasajeros() {
  const { isLoading, userInfo } = useAuth();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  if (!PERFILES.includes(userInfo.perfil)) return <Redirect href="/(tabs)" />;
  return <ChoferListaPasajerosContenido />;
}

/** Abre la app de mapas buscando la dirección (en la ciudad del viaje, si la sabemos). */
const abrirMapa = (direccion: string, ciudad?: string) => {
  const q = encodeURIComponent(ciudad ? `${direccion}, ${ciudad}` : direccion);
  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`).catch(() => {});
};

function ChoferListaPasajerosContenido() {
  const { id, origen, destino } = useLocalSearchParams<{ id: string; origen?: string; destino?: string }>();
  const router = useRouter();
  const background = useThemeColor({}, "background");
  const headerText = useThemeColor({}, "headerText");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");
  const success = useThemeColor({}, "success");
  const warning = useThemeColor({}, "warning");
  const borderSubtle = useThemeColor({}, "borderSubtle");

  const [pasajeros, setPasajeros] = useState<Pasajero[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busqueda, setBusqueda] = useState("");

  const cargar = useCallback(async () => {
    try {
      setError("");
      const data = await listarPasajeroPorViaje(Number(id));
      setPasajeros(Array.isArray(data) ? data : []);
    } catch {
      setError("No pudimos cargar los pasajeros. Revisá tu conexión.");
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const pagados = pasajeros.filter((p) => p.pagado).length;
  const sinPagar = pasajeros.length - pagados;

  const visibles = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    return pasajeros
      .filter((p) => (filtro === "pagados" ? p.pagado : filtro === "sinPagar" ? !p.pagado : true))
      .filter(
        (p) =>
          !t ||
          [p.nombre, p.apellido, p.dni, p.ubicacionOrigen, p.ubicacionDestino].some((c) => String(c ?? "").toLowerCase().includes(t))
      )
      .sort((a, b) => `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`));
  }, [pasajeros, filtro, busqueda]);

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
        <HeaderBand style={{ paddingBottom: 56 }}>
          <Text style={[styles.ruta, { color: headerText }]} numberOfLines={2}>
            {origen ?? "Origen"} → {destino ?? "Destino"}
          </Text>
        </HeaderBand>

        <View style={styles.overlap}>
          <Card style={styles.resumen}>
            <View style={styles.stats}>
              <StatTile label="Pasajeros" value={cargando ? "–" : pasajeros.length} icon="people" color={primary} />
              <StatTile label="Pagados" value={cargando ? "–" : pagados} icon="checkmark-circle" color={success} />
              <StatTile label="Sin pagar" value={cargando ? "–" : sinPagar} icon="time" color={warning} />
            </View>
            <Button
              variant="secondary"
              size="md"
              icon="map-outline"
              fullWidth
              onPress={() =>
                router.push({
                  pathname: "/pantallas/recorridoViaje" as any,
                  params: { id: String(id), origen: String(origen ?? ""), destino: String(destino ?? "") },
                })
              }
            >
              Ver recorrido en el mapa
            </Button>
          </Card>

          {pasajeros.length > 5 && <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder="Buscar por nombre, DNI o dirección" />}

          <ChipGroup<Filtro>
            value={filtro}
            onChange={setFiltro}
            options={[
              { key: "todos", label: "Todos", count: pasajeros.length },
              { key: "sinPagar", label: "Sin pagar", count: sinPagar },
              { key: "pagados", label: "Pagados", count: pagados },
            ]}
          />

          {cargando ? (
            <ActivityIndicator size="large" color={primary} style={{ marginTop: 32 }} />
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
          ) : visibles.length === 0 ? (
            <EmptyState
              icon="people-outline"
              title={pasajeros.length === 0 ? "Todavía no hay pasajeros" : "Sin resultados"}
              description={pasajeros.length === 0 ? "Cuando alguien reserve este viaje lo vas a ver acá." : "Probá con otro filtro o búsqueda."}
            />
          ) : (
            visibles.map((p) => (
              <Card key={p.id} style={styles.card}>
                <View style={styles.cabecera}>
                  <View style={[styles.avatar, { backgroundColor: `${primary}1A` }]}>
                    <Text style={[styles.iniciales, { color: primary }]}>
                      {`${p.nombre?.[0] ?? ""}${p.apellido?.[0] ?? ""}`.toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.nombre, { color: text }]} numberOfLines={1}>
                      {p.nombre} {p.apellido}
                    </Text>
                    <Text style={[styles.dni, { color: textSecondary }]}>DNI {p.dni}</Text>
                  </View>
                  <Badge variant={p.pagado ? "success" : "warning"} icon={p.pagado ? "checkmark-circle" : "time-outline"} size="sm">
                    {p.pagado ? "Pagado" : "Sin pagar"}
                  </Badge>
                </View>

                <View style={[styles.paradas, { borderTopColor: borderSubtle }]}>
                  <Parada icono="arrow-up-circle" color={primary} titulo="Sube en" direccion={p.ubicacionOrigen} ciudad={origen} />
                  <Parada icono="arrow-down-circle" color={success} titulo="Baja en" direccion={p.ubicacionDestino} ciudad={destino} />
                </View>
              </Card>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Parada({
  icono,
  color,
  titulo,
  direccion,
  ciudad,
}: {
  icono: keyof typeof Ionicons.glyphMap;
  color: string;
  titulo: string;
  direccion?: string;
  ciudad?: string;
}) {
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");
  return (
    <View style={styles.parada}>
      <Ionicons name={icono} size={18} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.paradaTitulo, { color: textSecondary }]}>{titulo}</Text>
        <Text style={[styles.paradaDireccion, { color: text }]}>{direccion || "Sin indicar"}</Text>
      </View>
      {!!direccion && (
        <Pressable
          onPress={() => abrirMapa(direccion, ciudad)}
          hitSlop={8}
          accessibilityRole="link"
          accessibilityLabel={`Cómo llegar a ${direccion}`}
          style={styles.comoLlegar}
        >
          <Ionicons name="navigate-outline" size={16} color={primary} />
          <Text style={[styles.comoLlegarTexto, { color: primary }]}>Cómo llegar</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ruta: { fontSize: 20, fontWeight: "800" },
  overlap: { marginTop: -44, paddingHorizontal: 16, gap: 12 },
  resumen: { borderRadius: 18, gap: 14 },
  stats: { flexDirection: "row", gap: 12 },
  card: { borderRadius: 16 },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  iniciales: { fontSize: 14, fontWeight: "800" },
  nombre: { fontSize: 16, fontWeight: "700" },
  dni: { fontSize: 13, marginTop: 2 },
  paradas: { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, gap: 10 },
  parada: { flexDirection: "row", alignItems: "center", gap: 10 },
  paradaTitulo: { fontSize: 12, fontWeight: "600" },
  paradaDireccion: { fontSize: 14, fontWeight: "600", marginTop: 1 },
  comoLlegar: { flexDirection: "row", alignItems: "center", gap: 4 },
  comoLlegarTexto: { fontSize: 13, fontWeight: "700" },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});
