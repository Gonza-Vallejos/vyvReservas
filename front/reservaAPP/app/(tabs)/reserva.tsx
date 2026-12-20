import React, { useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Alert,
  ActivityIndicator,
  Linking,
  Pressable,
} from "react-native";
import { Redirect, router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../context/AuthContext";
import { obtenerReservas } from "../../services/reservaService";
import { crearPreferencia } from "../../services/pagoService";
import { useThemeColor } from "@/components/Themed";
import { useFocusEffect } from "@react-navigation/native";
import ScreenContainer from "@/components/ui/ScreenContainer";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import FechaViaje from "@/components/ui/FechaViaje";
import { faltan } from "@/utils/fechas";

const ULTIMA_RESERVA_ID_KEY = "ultimaReservaId";

interface Trip {
  id: number;
  origenLocalidad: string;
  destinoLocalidad: string;
  horarioSalida: string;
  fechaViaje: string;
  precio: number;
}

interface Passenger {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
}

interface Reservation {
  id: number;
  fechaReserva: string;
  estado?: string;
  estadoPago?: string;
  codigoReserva?: string;
  total?: number;
  viaje?: Trip;
  Viaje?: Trip;
  pasajeros?: Passenger[];
  Pasajeros?: Passenger[];
}

const getTrip = (reserva: Reservation) => reserva?.viaje || reserva?.Viaje || ({} as Trip);
const getPassengers = (reserva: Reservation) =>
  reserva?.pasajeros || reserva?.Pasajeros || [];

const formatCurrency = (value: number) =>
  Number(value || 0).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });

const parseDeparture = (trip: Trip) => {
  if (!trip?.fechaViaje) return null;
  const fecha = String(trip.fechaViaje).split("T")[0];
  const [year, month, day] = fecha.split("-").map((n) => parseInt(n, 10));
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  if (trip.horarioSalida) {
    const [hours, minutes] = String(trip.horarioSalida).split(":");
    if (hours && minutes) {
      date.setHours(parseInt(hours, 10), parseInt(minutes, 10), 0, 0);
    }
  }
  return date;
};

const classifyReservation = (reserva: Reservation) => {
  const trip = getTrip(reserva);
  const departure = parseDeparture(trip);
  const now = new Date();
  const estado = String(reserva?.estado || "").toLowerCase();
  const estadoPago = String(reserva?.estadoPago || "").toLowerCase();

  const isCancelled = estado === "cancelada";
  const isPaid =
    estadoPago === "pagado" || estado === "pagado" || estado === "pagada";
  const isPending = estado === "pendiente" || estadoPago === "pendiente";
  const isConfirmed = estado === "confirmada";
  const isPast = departure ? departure <= now : false;
  const needsPayment = isPending || (isConfirmed && !isPaid);

  return { isCancelled, isPaid, isPending, isConfirmed, isPast, departure, needsPayment };
};

const statusBadgeProps = (reserva: Reservation) => {
  const estado = String(reserva?.estado || "").toLowerCase();
  const estadoPago = String(reserva?.estadoPago || "").toLowerCase();

  if (estado === "cancelada") return { variant: "error" as const, label: "Cancelada" };
  if (estadoPago === "pagado" || estado === "pagado" || estado === "pagada")
    return { variant: "success" as const, label: "Pagada" };
  if (estado === "pendiente" || estadoPago === "pendiente")
    return { variant: "warning" as const, label: "Pendiente de pago" };
  if (estado === "confirmada") return { variant: "success" as const, label: "Confirmada" };
  return { variant: "default" as const, label: reserva?.estado || "Reserva" };
};

type Tipo = "confirmada" | "pendiente" | "historial";

export default function MisReservasScreen() {
  const { userInfo, isLoading: authLoading } = useAuth();
  const isCliente =
    !userInfo ||
    userInfo.perfil === "usuarioCliente" ||
    userInfo.perfil === "cliente" ||
    userInfo.perfil_id === 2;

  if (!authLoading && !isCliente) {
    return <Redirect href="/(tabs)" />;
  }
  return <MisReservasScreenContenido />;
}

function MisReservasScreenContenido() {
  const { userInfo, isLoading: authLoading, isLoggedIn } = useAuth();
  const [reservas, setReservas] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [payingId, setPayingId] = useState<number | null>(null);
  const [verHistorial, setVerHistorial] = useState(false);

  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const primary = useThemeColor({}, "primary");
  const background = useThemeColor({}, "background");
  const border = useThemeColor({}, "border");

  const fetchReservas = useCallback(async () => {
    if (!userInfo?.id) {
      setError("No se pudo obtener el ID del usuario");
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const data = await obtenerReservas(userInfo.id);
      setReservas(data);
    } catch {
      setError("No pudimos cargar tus reservas. Intentá de nuevo en unos instantes.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userInfo?.id]);

  useFocusEffect(
    useCallback(() => {
      if (!authLoading && isLoggedIn) {
        fetchReservas();
      }
    }, [authLoading, isLoggedIn, fetchReservas])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchReservas();
  };

  const grouped = useMemo(() => {
    const upcoming: Reservation[] = [];
    const pending: Reservation[] = [];
    const history: Reservation[] = [];

    reservas.forEach((reserva) => {
      const { isCancelled, isPending, isPast } = classifyReservation(reserva);
      if (isCancelled || isPast) history.push(reserva);
      else if (isPending) pending.push(reserva);
      else upcoming.push(reserva);
    });

    const sortByDeparture = (a: Reservation, b: Reservation, direction: "asc" | "desc" = "asc") => {
      const da = parseDeparture(getTrip(a));
      const db = parseDeparture(getTrip(b));
      if (!da || !db) return 0;
      return direction === "asc" ? da.getTime() - db.getTime() : db.getTime() - da.getTime();
    };

    upcoming.sort((a, b) => sortByDeparture(a, b, "asc"));
    pending.sort((a, b) => sortByDeparture(a, b, "asc"));
    history.sort((a, b) => sortByDeparture(a, b, "desc"));

    return { upcoming, pending, history };
  }, [reservas]);

  const handlePayment = async (reserva: Reservation) => {
    setPayingId(reserva.id);
    try {
      await AsyncStorage.setItem(ULTIMA_RESERVA_ID_KEY, String(reserva.id));
      const response = await crearPreferencia(reserva.id);
      const { initPoint } = response?.data || response || {};
      if (initPoint) {
        Linking.openURL(initPoint);
      } else {
        Alert.alert("Error", "No se pudo generar el link de pago");
      }
    } catch (err: any) {
      const message = err?.response?.data?.message || "Error al iniciar el pago";
      Alert.alert("Error", message);
    } finally {
      setPayingId(null);
    }
  };

  const handleView = (reserva: Reservation) => {
    router.push({ pathname: "/pantallas/confirmarReserva", params: { reservaId: String(reserva.id) } });
  };

  const handleReceipt = (reserva: Reservation) => {
    router.push({ pathname: "/pantallas/comprobante", params: { reservaId: String(reserva.id) } });
  };

  if (authLoading || loading) {
    return (
      <View style={[styles.loader, { backgroundColor: background }]}>
        <ActivityIndicator size="large" color={primary} />
        <Text style={[styles.loaderText, { color: textSecondary }]}>Cargando reservas…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <ScreenContainer scrollEnabled={false}>
        <EmptyState
          icon="alert-circle-outline"
          title="No pudimos cargar tus reservas"
          description={error}
          action={{ label: "Reintentar", onPress: fetchReservas }}
        />
      </ScreenContainer>
    );
  }

  const activas = grouped.upcoming.length + grouped.pending.length;
  const totalCount = activas + grouped.history.length;

  const renderCards = (data: Reservation[], tipo: Tipo) =>
    data.map((reserva) => (
      <ReservationCard
        key={reserva.id}
        reserva={reserva}
        tipo={tipo}
        onPay={handlePayment}
        onView={handleView}
        onReceipt={handleReceipt}
        payingId={payingId}
      />
    ));

  return (
    <ScreenContainer scrollEnabled={false}>
      <ScrollView
        style={[styles.scroll, { backgroundColor: background }]}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={primary} />}
      >
        <View style={styles.pageHeader}>
          <View style={[styles.headerIconCircle, { backgroundColor: `${primary}12` }]}>
            <Ionicons name="ticket-outline" size={28} color={primary} />
          </View>
          <View>
            <Text style={[styles.pageTitle, { color: text }]} allowFontScaling>
              Mis Reservas
            </Text>
            <Text style={[styles.pageSubtitle, { color: textSecondary }]} allowFontScaling>
              {activas === 0
                ? "No tenés viajes por delante"
                : `${activas} ${activas === 1 ? "viaje por delante" : "viajes por delante"}`}
            </Text>
          </View>
        </View>

        {totalCount === 0 ? (
          <EmptyState
            icon="ticket-outline"
            title="Aún no tenés reservas"
            description="Cuando reserves tu próximo viaje, vas a encontrarlo acá. Busca pasajes y reservá en segundos."
            action={{ label: "Buscar mi primer viaje", onPress: () => router.push("/(tabs)/viajes") }}
          />
        ) : (
          <>
            {grouped.upcoming.length > 0 && (
              <Seccion
                tipo="confirmada"
                titulo="Próximos viajes"
                descripcion="Pagados y confirmados"
                cantidad={grouped.upcoming.length}
              >
                {renderCards(grouped.upcoming, "confirmada")}
              </Seccion>
            )}

            {grouped.pending.length > 0 && (
              <Seccion
                tipo="pendiente"
                titulo="Pendientes de pago"
                descripcion="Pagalas antes del viaje para asegurar tu lugar"
                cantidad={grouped.pending.length}
              >
                {renderCards(grouped.pending, "pendiente")}
              </Seccion>
            )}

            {activas === 0 && (
              <EmptyState
                icon="bus-outline"
                title="No tenés viajes por delante"
                description="Buscá tu próximo destino y reservá en segundos."
                action={{ label: "Buscar viajes", onPress: () => router.push("/(tabs)/viajes") }}
              />
            )}

            {grouped.history.length > 0 && (
              <View style={styles.historial}>
                <View style={styles.separador}>
                  <View style={[styles.linea, { backgroundColor: border }]} />
                  <Text style={[styles.separadorTexto, { color: textMuted }]}>HISTORIAL</Text>
                  <View style={[styles.linea, { backgroundColor: border }]} />
                </View>
                <Pressable
                  onPress={() => setVerHistorial((v) => !v)}
                  style={styles.historialToggle}
                  accessibilityRole="button"
                >
                  <Ionicons name="time-outline" size={18} color={textMuted} />
                  <Text style={[styles.historialTexto, { color: textMuted }]}>
                    Finalizadas y canceladas ({grouped.history.length})
                  </Text>
                  <Ionicons name={verHistorial ? "chevron-up" : "chevron-down"} size={18} color={textMuted} />
                </Pressable>
                {verHistorial && renderCards(grouped.history, "historial")}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

/** Encabezado de sección con barra de color, para separar bien los grupos. */
function Seccion({
  tipo,
  titulo,
  descripcion,
  cantidad,
  children,
}: {
  tipo: Exclude<Tipo, "historial">;
  titulo: string;
  descripcion: string;
  cantidad: number;
  children: React.ReactNode;
}) {
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const success = useThemeColor({}, "success");
  const warning = useThemeColor({}, "warning");
  const color = tipo === "pendiente" ? warning : success;

  return (
    <View style={styles.section}>
      <View style={[styles.sectionHeader, { backgroundColor: `${color}12`, borderLeftColor: color }]}>
        <Ionicons
          name={tipo === "pendiente" ? "alert-circle" : "checkmark-circle"}
          size={22}
          color={color}
        />
        <View style={styles.flex}>
          <Text style={[styles.sectionTitle, { color: text }]} allowFontScaling>
            {titulo}
          </Text>
          <Text style={[styles.sectionDesc, { color: textSecondary }]} allowFontScaling>
            {descripcion}
          </Text>
        </View>
        <View style={[styles.contador, { backgroundColor: color }]}>
          <Text style={styles.contadorTexto}>{cantidad}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

function ReservationCard({
  reserva,
  tipo,
  onPay,
  onView,
  onReceipt,
  payingId,
}: {
  reserva: Reservation;
  tipo: Tipo;
  onPay: (reserva: Reservation) => void;
  onView: (reserva: Reservation) => void;
  onReceipt: (reserva: Reservation) => void;
  payingId: number | null;
}) {
  const trip = getTrip(reserva);
  const passengers = getPassengers(reserva);
  const { isPaid, needsPayment } = classifyReservation(reserva);
  const status = statusBadgeProps(reserva);
  const total = reserva.total || trip.precio * (passengers.length || 1) || 0;
  const historial = tipo === "historial";
  const cuanto = historial ? null : faltan(String(trip.fechaViaje ?? ""));

  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const success = useThemeColor({}, "success");
  const warning = useThemeColor({}, "warning");
  const surfaceMuted = useThemeColor({}, "surfaceMuted");
  const acento = tipo === "pendiente" ? warning : tipo === "confirmada" ? success : textMuted;

  return (
    <Card
      onPress={() => onView(reserva)}
      variant={historial ? "flat" : "elevated"}
      style={StyleSheet.flatten([
        styles.card,
        { borderLeftWidth: 4, borderLeftColor: acento },
        historial && { backgroundColor: surfaceMuted, opacity: 0.7 },
      ])}
      pressableProps={{ accessibilityLabel: `Ver reserva de ${trip.origenLocalidad} a ${trip.destinoLocalidad}` }}
    >
      <View style={styles.cardTop}>
        <FechaViaje
          fecha={String(trip.fechaViaje ?? "")}
          tono={tipo === "pendiente" ? "warning" : tipo === "confirmada" ? "success" : "muted"}
        />
        <View style={styles.flex}>
          <View style={styles.badgeRow}>
            <Badge variant={historial ? "neutral" : status.variant}>{historial && status.label !== "Cancelada" ? "Finalizada" : status.label}</Badge>
            {!!cuanto && (
              <Text style={[styles.cuanto, { color: acento }]} allowFontScaling>
                {cuanto}
              </Text>
            )}
          </View>
          <Text style={[styles.ruta, { color: historial ? textSecondary : text }]} numberOfLines={2} allowFontScaling>
            {trip.origenLocalidad || "?"} → {trip.destinoLocalidad || "?"}
          </Text>
          <Text style={[styles.meta, { color: textSecondary }]} allowFontScaling>
            {trip.horarioSalida?.substring(0, 5) || "--:--"} hs · {passengers.length} pasajero
            {passengers.length !== 1 ? "s" : ""}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={textMuted} />
      </View>

      {!historial && (
        <View style={styles.footer}>
          <View>
            <Text style={[styles.totalLabel, { color: textMuted }]}>{isPaid ? "Pagado" : "A pagar"}</Text>
            <Text style={[styles.total, { color: text }]} allowFontScaling>
              {formatCurrency(total)}
            </Text>
          </View>
          {needsPayment ? (
            <Button
              variant="primary"
              size="sm"
              loading={payingId === reserva.id}
              disabled={payingId === reserva.id}
              onPress={() => onPay(reserva)}
              icon="card-outline"
              iconPosition="left"
            >
              Pagar
            </Button>
          ) : isPaid ? (
            <Button variant="secondary" size="sm" onPress={() => onReceipt(reserva)} icon="receipt-outline" iconPosition="left">
              Comprobante
            </Button>
          ) : null}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, justifyContent: "center", alignItems: "center" },
  loaderText: { marginTop: 12, fontSize: 14, fontWeight: "600" },
  scroll: { flex: 1 },
  container: { padding: 16, paddingBottom: 32 },
  flex: { flex: 1 },
  pageHeader: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 20 },
  headerIconCircle: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  pageTitle: { fontSize: 24, fontWeight: "900" },
  pageSubtitle: { fontSize: 14, fontWeight: "600" },
  section: { marginBottom: 22 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderLeftWidth: 4,
  },
  sectionTitle: { fontSize: 16, fontWeight: "800" },
  sectionDesc: { fontSize: 12, fontWeight: "600", marginTop: 1 },
  contador: { minWidth: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  contadorTexto: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  card: { marginBottom: 12 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" },
  cuanto: { fontSize: 12, fontWeight: "800" },
  ruta: { fontSize: 16, fontWeight: "800" },
  meta: { fontSize: 13, fontWeight: "600", marginTop: 2 },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
  },
  totalLabel: { fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  total: { fontSize: 19, fontWeight: "900" },
  historial: { marginTop: 4 },
  separador: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  linea: { flex: 1, height: 1 },
  separadorTexto: { fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  historialToggle: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, marginBottom: 6 },
  historialTexto: { flex: 1, fontSize: 14, fontWeight: "700" },
});
