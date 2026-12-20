import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Linking, Pressable } from "react-native";
import { Redirect, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { Badge, Button, Card, ChipGroup, EmptyState, SearchBar, StatTile } from "@/components/ui";
import { listarReservasPorViaje } from "@/services/reservaService";
import { formatDate } from "@/utils/dateFormatter";
import { textoCobro } from "@/utils/cobros";

interface Reserva {
  id: number;
  fechaReserva: string;
  pagado?: boolean;
  medioPago?: "online" | "mostrador" | null;
  cobradoPor?: { id: number; nombre: string } | null;
  Usuario?: { nombre?: string; apellido?: string; email?: string; telefono?: string | number };
  Pasajeros?: { id: number; nombre: string; apellido: string; dni?: string | number }[];
}

type Filtro = "todas" | "sinPagar" | "pagadas";

export default function ReservasPorViaje() {
  const { isLoading, userInfo } = useAuth();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  if (!["usuarioEmpresa", "usuarioMostrador"].includes(userInfo.perfil)) return <Redirect href="/(tabs)" />;
  return <ReservasPorViajeContenido />;
}

const soloDigitos = (t: unknown) => String(t ?? "").replace(/\D/g, "");

function ReservasPorViajeContenido() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const background = useThemeColor({}, "background");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");
  const success = useThemeColor({}, "success");
  const warning = useThemeColor({}, "warning");
  const borderSubtle = useThemeColor({}, "borderSubtle");

  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busqueda, setBusqueda] = useState("");

  const cargar = useCallback(async () => {
    if (!id) return;
    try {
      setError("");
      const data = await listarReservasPorViaje(Number(id));
      setReservas(Array.isArray(data) ? data : []);
    } catch {
      setError("No pudimos cargar las reservas. Revisá tu conexión.");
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

  const pasajeros = reservas.reduce((n, r) => n + (r.Pasajeros?.length ?? 0), 0);
  const pagadas = reservas.filter((r) => r.pagado).length;
  const sinPagar = reservas.length - pagadas;

  const visibles = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    return reservas
      .filter((r) => (filtro === "pagadas" ? r.pagado : filtro === "sinPagar" ? !r.pagado : true))
      .filter((r) => {
        if (!t) return true;
        const campos = [
          r.id,
          r.Usuario?.nombre,
          r.Usuario?.apellido,
          r.Usuario?.telefono,
          ...(r.Pasajeros ?? []).flatMap((p) => [p.nombre, p.apellido, p.dni]),
        ];
        return campos.some((c) => String(c ?? "").toLowerCase().includes(t));
      });
  }, [reservas, filtro, busqueda]);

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
            cargar();
          }}
          colors={[primary]}
          tintColor={primary}
        />
      }
    >
      <Card style={styles.resumen}>
        <View style={styles.stats}>
          <StatTile label="Reservas" value={cargando ? "–" : reservas.length} icon="receipt" color={primary} />
          <StatTile label="Pasajeros" value={cargando ? "–" : pasajeros} icon="people" color={primary} />
          <StatTile label="Sin pagar" value={cargando ? "–" : sinPagar} icon="time" color={sinPagar ? warning : success} />
        </View>
      </Card>

      {reservas.length > 4 && <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder="Buscar por cliente, pasajero o DNI" />}

      <ChipGroup<Filtro>
        value={filtro}
        onChange={setFiltro}
        options={[
          { key: "todas", label: "Todas", count: reservas.length },
          { key: "sinPagar", label: "Sin pagar", count: sinPagar },
          { key: "pagadas", label: "Pagadas", count: pagadas },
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
          icon="receipt-outline"
          title={reservas.length === 0 ? "Todavía no hay reservas" : "Sin resultados"}
          description={reservas.length === 0 ? "Cuando alguien reserve este viaje lo vas a ver acá." : "Probá con otro filtro o búsqueda."}
        />
      ) : (
        visibles.map((r) => {
          const tel = soloDigitos(r.Usuario?.telefono);
          const cliente = [r.Usuario?.nombre, r.Usuario?.apellido].filter(Boolean).join(" ");
          return (
            <Card key={r.id} style={styles.card}>
              <View style={styles.cabecera}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.titulo, { color: text }]}>Reserva #{r.id}</Text>
                  <Text style={[styles.sub, { color: textSecondary }]}>
                    {formatDate(r.fechaReserva)}
                    {cliente ? ` · ${cliente}` : ""}
                  </Text>
                  {!!textoCobro(r) && <Text style={[styles.sub, { color: success, fontWeight: "700" }]}>{textoCobro(r)}</Text>}
                </View>
                <Badge variant={r.pagado ? "success" : "warning"} icon={r.pagado ? "checkmark-circle" : "time-outline"} size="sm">
                  {r.pagado ? "Pagada" : "Sin pagar"}
                </Badge>
              </View>

              <View style={[styles.pasajeros, { borderTopColor: borderSubtle }]}>
                {(r.Pasajeros ?? []).map((p) => (
                  <View key={p.id} style={styles.pasajero}>
                    <Ionicons name="person-outline" size={15} color={textSecondary} />
                    <Text style={[styles.pasajeroNombre, { color: text }]} numberOfLines={1}>
                      {p.nombre} {p.apellido}
                    </Text>
                    {p.dni != null && <Text style={[styles.dni, { color: textSecondary }]}>DNI {p.dni}</Text>}
                  </View>
                ))}
                {(r.Pasajeros?.length ?? 0) === 0 && <Text style={[styles.sub, { color: textSecondary }]}>Sin pasajeros cargados</Text>}
              </View>

              {!!tel && (
                <View style={[styles.contacto, { borderTopColor: borderSubtle }]}>
                  <Contacto icono="call-outline" texto="Llamar" color={primary} onPress={() => Linking.openURL(`tel:${tel}`)} />
                  <Contacto
                    icono="logo-whatsapp"
                    texto="WhatsApp"
                    color={success}
                    onPress={() => Linking.openURL(`https://wa.me/${tel.startsWith("54") ? tel : `54${tel}`}`)}
                  />
                </View>
              )}
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}

function Contacto({
  icono,
  texto,
  color,
  onPress,
}: {
  icono: keyof typeof Ionicons.glyphMap;
  texto: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" style={styles.contactoBoton}>
      <Ionicons name={icono} size={17} color={color} />
      <Text style={[styles.contactoTexto, { color }]}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: 16, gap: 12, paddingBottom: 32, width: "100%", maxWidth: 720, alignSelf: "center" },
  resumen: { borderRadius: 18 },
  stats: { flexDirection: "row", gap: 12 },
  card: { borderRadius: 16 },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 10 },
  titulo: { fontSize: 16, fontWeight: "800" },
  sub: { fontSize: 13, marginTop: 2 },
  pasajeros: { marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  pasajero: { flexDirection: "row", alignItems: "center", gap: 8 },
  pasajeroNombre: { flex: 1, fontSize: 14, fontWeight: "600" },
  dni: { fontSize: 12 },
  contacto: { flexDirection: "row", gap: 22, marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  contactoBoton: { flexDirection: "row", alignItems: "center", gap: 6 },
  contactoTexto: { fontSize: 14, fontWeight: "700" },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});
