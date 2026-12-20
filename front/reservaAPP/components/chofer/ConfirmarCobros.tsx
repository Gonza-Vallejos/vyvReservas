import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "@/components/Themed";
import { Badge, Button, Card, ChipGroup, EmptyState, HeaderBand, StatTile } from "@/components/ui";
import { listarReservasYPasajerosPorViaje } from "@/services/reservaService";
import { textoCobro } from "@/utils/cobros";

interface Reserva {
  reservaId: number;
  fechaReserva?: string;
  pasajeros: { id: number; nombre?: string; apellido?: string; dni?: string | number; ubicacionOrigen?: string }[];
  pagado?: boolean;
  medioPago?: "online" | "mostrador" | null;
  cobradoPor?: { id: number; nombre: string } | null;
}

type Filtro = "pendientes" | "cobradas";

/**
 * Reservas de un viaje asignado al chofer, para cobrar en efectivo al subir.
 * El chofer solo registra cobros: no puede quitar pasajeros (lo hace el mostrador o el cliente).
 */
export default function ConfirmarCobros({ id, origen, destino, fecha, hora }: { id?: string; origen?: string; destino?: string; fecha?: string; hora?: string }) {
  const background = useThemeColor({}, "background");
  const headerText = useThemeColor({}, "headerText");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");
  const success = useThemeColor({}, "success");
  const warning = useThemeColor({}, "warning");
  const borde = useThemeColor({}, "borderSubtle");

  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("pendientes");

  const cargar = useCallback(async () => {
    if (!id) return;
    try {
      setError("");
      setReservas(await listarReservasYPasajerosPorViaje(Number(id)));
    } catch (e: any) {
      setError(
        e?.response?.status === 403
          ? "Este viaje no está asignado a vos. Solo podés cobrar las reservas de tus viajes."
          : "No pudimos cargar las reservas. Revisá tu conexión."
      );
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, [id]);

  // Se recarga al volver de registrar un cobro.
  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const pendientes = useMemo(() => reservas.filter((r) => !r.pagado), [reservas]);
  const cobradas = useMemo(() => reservas.filter((r) => r.pagado), [reservas]);
  const visibles = filtro === "pendientes" ? pendientes : cobradas;
  const pasajerosPendientes = pendientes.reduce((n, r) => n + r.pasajeros.length, 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: background }}
      contentContainerStyle={{ paddingBottom: 32 }}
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
        {!!(fecha || hora) && (
          <Text style={[styles.cuando, { color: headerText }]}>{[fecha, hora ? `${hora} hs` : ""].filter(Boolean).join(" · ")}</Text>
        )}
      </HeaderBand>

      <View style={styles.overlap}>
        <Card style={styles.resumen}>
          <View style={styles.stats}>
            <StatTile label="Por cobrar" value={cargando ? "–" : pendientes.length} icon="time" color={warning} />
            <StatTile label="Pasajeros" value={cargando ? "–" : pasajerosPendientes} icon="people" color={primary} />
            <StatTile label="Cobradas" value={cargando ? "–" : cobradas.length} icon="checkmark-circle" color={success} />
          </View>
        </Card>

        <ChipGroup<Filtro>
          value={filtro}
          onChange={setFiltro}
          options={[
            { key: "pendientes", label: "Por cobrar", count: pendientes.length },
            { key: "cobradas", label: "Cobradas", count: cobradas.length },
          ]}
        />

        {cargando ? (
          <ActivityIndicator size="large" color={primary} style={{ marginTop: 32 }} />
        ) : error ? (
          <View style={styles.centro}>
            <EmptyState icon="lock-closed-outline" title="No se pudo abrir" description={error} />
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
            icon={filtro === "pendientes" ? "checkmark-done-outline" : "receipt-outline"}
            title={filtro === "pendientes" ? (reservas.length ? "¡Todo cobrado!" : "Sin reservas") : "Todavía no hay cobros"}
            description={filtro === "pendientes" && !reservas.length ? "Este viaje todavía no tiene reservas." : undefined}
          />
        ) : (
          visibles.map((r) => (
            <Card key={r.reservaId} style={styles.card}>
              <View style={styles.cabecera}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.titulo, { color: text }]}>Reserva #{r.reservaId}</Text>
                  {!!textoCobro(r) && <Text style={[styles.sub, { color: success, fontWeight: "700" }]}>{textoCobro(r)}</Text>}
                </View>
                <Badge variant={r.pagado ? "success" : "warning"} icon={r.pagado ? "checkmark-circle" : "time-outline"} size="sm">
                  {r.pagado ? "Pagada" : "Sin pagar"}
                </Badge>
              </View>
              <View style={[styles.pasajeros, { borderTopColor: borde }]}>
                {r.pasajeros.map((p) => (
                  <View key={p.id} style={styles.pasajero}>
                    <Ionicons name="person-outline" size={15} color={textSecondary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.nombre, { color: text }]} numberOfLines={1}>
                        {`${p.nombre ?? ""} ${p.apellido ?? ""}`.trim() || "Sin nombre"}
                        {p.dni != null ? <Text style={{ color: textSecondary, fontWeight: "500" }}>{`  DNI ${p.dni}`}</Text> : null}
                      </Text>
                      {!!p.ubicacionOrigen && (
                        <Text style={[styles.sub, { color: textSecondary }]} numberOfLines={1}>
                          Sube en {p.ubicacionOrigen}
                        </Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>
              {!r.pagado && (
                <Button
                  variant="primary"
                  size="md"
                  icon="cash-outline"
                  fullWidth
                  style={{ marginTop: 12 }}
                  onPress={() => router.push({ pathname: "/pantallas/ventaReserva", params: { id: r.reservaId } })}
                >
                  Registrar cobro
                </Button>
              )}
            </Card>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  ruta: { fontSize: 20, fontWeight: "800" },
  cuando: { fontSize: 14, fontWeight: "600", opacity: 0.9, marginTop: 4 },
  overlap: { marginTop: -44, paddingHorizontal: 16, gap: 12 },
  resumen: { borderRadius: 18 },
  stats: { flexDirection: "row", gap: 12 },
  card: { borderRadius: 16 },
  cabecera: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  titulo: { fontSize: 16, fontWeight: "800" },
  pasajeros: { marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 10 },
  pasajero: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  nombre: { fontSize: 14, fontWeight: "700" },
  sub: { fontSize: 12, marginTop: 2 },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});
