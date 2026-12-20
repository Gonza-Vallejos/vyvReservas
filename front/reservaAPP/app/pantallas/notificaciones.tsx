import React, { useCallback, useEffect } from "react";
import { View, Text, Pressable, StyleSheet, ActivityIndicator, RefreshControl, ScrollView } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { useAsyncData } from "@/hooks/useAsyncData";
import { Button, EmptyState } from "@/components/ui";
import {
  alCambiarNotificaciones,
  listarNotificaciones,
  marcarLeida,
  marcarTodasLeidas,
  type Notificacion,
} from "@/services/notificacionService";

const ICONOS: Record<string, keyof typeof Ionicons.glyphMap> = {
  reserva_creada: "ticket-outline",
  viaje_manana: "bus-outline",
  pago_pendiente: "card-outline",
};

/** "Hace 5 min", "Ayer 14:30", "12/12 09:15". */
const cuando = (iso: string) => {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "";
  const min = Math.round((Date.now() - fecha.getTime()) / 60000);
  if (min < 1) return "Recién";
  if (min < 60) return `Hace ${min} min`;
  const hora = fecha.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  const hoy = new Date();
  const ayer = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 1);
  if (fecha.toDateString() === hoy.toDateString()) return `Hoy ${hora}`;
  if (fecha.toDateString() === ayer.toDateString()) return `Ayer ${hora}`;
  return `${fecha.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" })} ${hora}`;
};

export default function NotificacionesScreen() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  return <Contenido esCliente={userInfo?.perfil === "usuarioCliente" || Number(userInfo?.perfil_id) === 2} />;
}

function Contenido({ esCliente }: { esCliente: boolean }) {
  const router = useRouter();
  const background = useThemeColor({}, "background");
  const surface = useThemeColor({}, "surface");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");

  const cargar = useCallback(() => listarNotificaciones(), []);
  const { data, loading, error, refetch, setData } = useAsyncData<Notificacion[]>({ fetchFn: cargar });
  const lista = data || [];
  const hayNoLeidas = lista.some((n) => !n.leida);

  // Si llega un aviso con la pantalla abierta, se recarga.
  useEffect(() => alCambiarNotificaciones(() => { refetch(); }), [refetch]);

  const abrir = async (n: Notificacion) => {
    if (!n.leida) {
      setData((prev) => prev?.map((x) => (x.id === n.id ? { ...x, leida: true } : x)));
      marcarLeida(n.id).catch(() => {});
    }
    if (n.reservaId && esCliente) {
      router.push({ pathname: "/pantallas/confirmarReserva", params: { reservaId: String(n.reservaId) } });
    }
  };

  const leerTodas = async () => {
    setData((prev) => prev?.map((x) => ({ ...x, leida: true })));
    marcarTodasLeidas().catch(() => refetch());
  };

  if (loading && !data) {
    return (
      <View style={[styles.centro, { backgroundColor: background }]}>
        <ActivityIndicator color={primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: background }}
      contentContainerStyle={styles.contenido}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={refetch} />}
    >
      {error ? (
        <EmptyState
          icon="cloud-offline-outline"
          title="No se pudieron cargar los avisos"
          description={error}
          action={{ label: "Reintentar", onPress: refetch }}
        />
      ) : lista.length === 0 ? (
        <EmptyState
          icon="notifications-outline"
          title="Sin notificaciones"
          description="Acá vas a ver los avisos de tus reservas y viajes."
        />
      ) : (
        <>
          {hayNoLeidas && (
            <View style={styles.acciones}>
              <Button variant="ghost" size="sm" icon="checkmark-done-outline" onPress={leerTodas}>
                Marcar todas como leídas
              </Button>
            </View>
          )}
          {lista.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => abrir(n)}
              style={({ pressed }) => [
                styles.item,
                { backgroundColor: surface },
                !n.leida && { borderLeftColor: primary, borderLeftWidth: 4 },
                pressed && { opacity: 0.7 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`${n.leida ? "" : "No leída. "}${n.titulo}. ${n.mensaje}`}
            >
              <View style={[styles.icono, { backgroundColor: `${primary}1A` }]}>
                <Ionicons name={ICONOS[n.tipo] || "notifications-outline"} size={20} color={primary} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.fila}>
                  <Text style={[styles.titulo, { color: text }, !n.leida && styles.tituloNoLeida]} numberOfLines={1}>
                    {n.titulo}
                  </Text>
                  <Text style={[styles.hora, { color: textSecondary }]}>{cuando(n.createdAt)}</Text>
                </View>
                <Text style={[styles.mensaje, { color: textSecondary }]}>{n.mensaje}</Text>
              </View>
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: "center", justifyContent: "center" },
  contenido: { padding: 16, gap: 10, flexGrow: 1 },
  acciones: { alignItems: "flex-end" },
  item: {
    flexDirection: "row",
    gap: 12,
    padding: 14,
    borderRadius: 12,
    alignItems: "flex-start",
  },
  icono: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  fila: { flexDirection: "row", alignItems: "center", gap: 8 },
  titulo: { flex: 1, fontSize: 15, fontWeight: "600" },
  tituloNoLeida: { fontWeight: "800" },
  hora: { fontSize: 12 },
  mensaje: { fontSize: 14, marginTop: 2, lineHeight: 19 },
});
