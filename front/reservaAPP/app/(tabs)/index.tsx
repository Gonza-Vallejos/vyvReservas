import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import Card from "@/components/ui/Card";
import SearchForm from "@/components/ui/SearchForm";
import HeaderBand from "@/components/ui/HeaderBand";
import QuickActions, { QuickActionItem } from "@/components/ui/QuickActions";
import SectionHeader from "@/components/ui/SectionHeader";
import StatTile from "@/components/ui/StatTile";
import FechaViaje, { TonoFecha } from "@/components/ui/FechaViaje";
import { faltan } from "@/utils/fechas";
import { obtenerViajesPorEmpresa, obtenerViajesPorChofer } from "../../services/viajeServices";
import { obtenerReservasPorEmpresa, obtenerReservas } from "../../services/reservaService";
import { formatTime } from "@/utils/dateFormatter";

type Rol = "cliente" | "empresa" | "mostrador" | "chofer" | "admin";

const rolDe = (perfil?: string): Rol => {
  switch (perfil) {
    case "usuarioEmpresa":
      return "empresa";
    case "usuarioMostrador":
      return "mostrador";
    case "usuarioChofer":
      return "chofer";
    case "usuarioAdministrador":
      return "admin";
    default:
      return "cliente";
  }
};

const ETIQUETA_ROL: Record<Rol, string> = {
  cliente: "Pasajero",
  empresa: "Dueño de empresa",
  mostrador: "Mostrador",
  chofer: "Chofer",
  admin: "Administrador",
};

/** Fecha local de hoy como "YYYY-MM-DD". */
const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const diaDe = (v: any) => String(v?.fechaViaje ?? "").slice(0, 10);
const claveOrden = (v: any) => `${diaDe(v)} ${String(v?.horarioSalida ?? "")}`;
const ruta = (v: any) => `${v?.origenLocalidad ?? "?"} → ${v?.destinoLocalidad ?? "?"}`;
const hora = (v: any) => `${formatTime(v?.horarioSalida)} hs`;

interface Resumen {
  stats: { label: string; value: string | number; icon: any; color?: string }[];
  proximos: {
    key: string;
    fecha: string;
    title: string;
    subtitle: string;
    /** Etiqueta de estado (por ejemplo "Pagada") y su color. */
    estado?: { texto: string; tono: TonoFecha };
    onPress?: () => void;
  }[];
}

export default function Index() {
  const { userInfo } = useAuth();
  const rol = rolDe(userInfo?.perfil);

  const background = useThemeColor({}, "background");
  const headerText = useThemeColor({}, "headerText");
  const textSecondary = useThemeColor({}, "textSecondary");
  const text = useThemeColor({}, "text");
  const primary = useThemeColor({}, "primary");
  const success = useThemeColor({}, "success");
  const warning = useThemeColor({}, "warning");

  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [cargando, setCargando] = useState(false);
  const [refrescando, setRefrescando] = useState(false);

  const cargar = useCallback(async () => {
    if (!userInfo) return;
    const hoy = hoyISO();
    try {
      if (rol === "empresa" || rol === "mostrador") {
        const empresaId = userInfo.empresa_id;
        if (!empresaId) return setResumen(null);
        const [viajes, reservas] = await Promise.all([
          obtenerViajesPorEmpresa(empresaId).catch(() => []),
          obtenerReservasPorEmpresa(empresaId).catch(() => []),
        ]);
        const proximos = viajes.filter((v: any) => diaDe(v) >= hoy).sort((a: any, b: any) => claveOrden(a).localeCompare(claveOrden(b)));
        const reservasProximas = reservas.filter((r: any) => diaDe(r.Viaje) >= hoy);
        const pasajerosPorViaje: Record<number, number> = {};
        for (const r of reservasProximas) {
          pasajerosPorViaje[r.viajesId] = (pasajerosPorViaje[r.viajesId] || 0) + (r.Pasajeros?.length || 0);
        }
        setResumen({
          stats: [
            { label: "Viajes hoy", value: viajes.filter((v: any) => diaDe(v) === hoy).length, icon: "bus", color: primary },
            { label: "Reservas próximas", value: reservasProximas.length, icon: "ticket", color: success },
            { label: "Sin pagar", value: reservasProximas.filter((r: any) => !r.pagado).length, icon: "time", color: warning },
          ],
          proximos: proximos.slice(0, 4).map((v: any) => ({
            key: String(v.id),
            fecha: diaDe(v),
            title: ruta(v),
            subtitle: `${hora(v)} · ${pasajerosPorViaje[v.id] || 0} pasajeros`,
            onPress: () => router.push({ pathname: "/pantallas/listarReservasPorViaje", params: { id: v.id } }),
          })),
        });
      } else if (rol === "chofer") {
        const viajes = await obtenerViajesPorChofer(userInfo.id).catch(() => []);
        const proximos = viajes.filter((v: any) => diaDe(v) >= hoy).sort((a: any, b: any) => claveOrden(a).localeCompare(claveOrden(b)));
        setResumen({
          stats: [
            { label: "Viajes hoy", value: viajes.filter((v: any) => diaDe(v) === hoy).length, icon: "bus", color: primary },
            { label: "Próximos", value: proximos.length, icon: "calendar", color: success },
          ],
          proximos: proximos.slice(0, 4).map((v: any) => ({
            key: String(v.id),
            fecha: diaDe(v),
            title: ruta(v),
            subtitle: hora(v),
            onPress: () =>
              router.push({
                pathname: "/pantallas/choferListaPasajeros",
                params: { id: v.id, origen: v.origenLocalidad, destino: v.destinoLocalidad },
              }),
          })),
        });
      } else if (rol === "cliente") {
        const reservas = await obtenerReservas().catch(() => []);
        const proximas = reservas
          .filter((r: any) => diaDe(r.Viaje) >= hoy)
          .sort((a: any, b: any) => claveOrden(a.Viaje).localeCompare(claveOrden(b.Viaje)));
        setResumen({
          stats: [],
          proximos: proximas.slice(0, 3).map((r: any) => ({
            key: String(r.id),
            fecha: diaDe(r.Viaje),
            title: ruta(r.Viaje),
            subtitle: `${hora(r.Viaje)} · ${r.Pasajeros?.length || 0} pasajero${(r.Pasajeros?.length || 0) === 1 ? "" : "s"}`,
            estado:
              r.estadoPago === "aprobado"
                ? { texto: "Pagada", tono: "success" as const }
                : { texto: "Falta pagar", tono: "warning" as const },
            onPress: () => router.push({ pathname: "/pantallas/confirmarReserva", params: { reservaId: String(r.id) } }),
          })),
        });
      } else {
        setResumen(null);
      }
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userInfo?.id, userInfo?.empresa_id, rol, primary, success, warning]);

  useFocusEffect(
    useCallback(() => {
      setCargando((c) => c || resumen === null);
      cargar();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cargar])
  );

  const ir = (pathname: string) => () => router.push(pathname as any);

  const acciones: QuickActionItem[] = (() => {
    switch (rol) {
      case "empresa":
        return [
          { icon: "map", label: "Viajes", onPress: ir("/(tabs)/listarViajes") },
          { icon: "ticket", label: "Reservas", onPress: ir("/(tabs)/listarReservas"), color: success },
          { icon: "bus", label: "Transportes", onPress: ir("/(tabs)/listarTransportes"), color: "#0EA5E9" },
          { icon: "people", label: "Empleados", onPress: ir("/(tabs)/empresaUsuarios"), color: "#8B5CF6" },
          { icon: "stats-chart", label: "Estadísticas", onPress: ir("/pantallas/reportes/reportesLista"), color: warning },
          { icon: "person", label: "Mi perfil", onPress: ir("/perfil"), color: "#64748B" },
        ];
      case "mostrador":
        return [
          { icon: "add", label: "Nuevo viaje", onPress: ir("/pantallas/crearViaje") },
          { icon: "map", label: "Viajes", onPress: ir("/(tabs)/listarViajes") },
          { icon: "ticket", label: "Reservas", onPress: ir("/(tabs)/listarReservas"), color: success },
          { icon: "bus", label: "Transportes", onPress: ir("/(tabs)/listarTransportes"), color: "#0EA5E9" },
          { icon: "people", label: "Choferes", onPress: ir("/(tabs)/empresaUsuarios"), color: "#8B5CF6" },
        ];
      case "chofer":
        return [
          { icon: "map", label: "Mis viajes", onPress: ir("/(tabs)/choferViajes") },
          { icon: "reader", label: "Reservas", onPress: ir("/(tabs)/choferReserva"), color: success },
          { icon: "person", label: "Mi perfil", onPress: ir("/perfil"), color: "#64748B" },
        ];
      case "admin":
        return [
          { icon: "add-circle", label: "Nueva empresa", onPress: ir("/(tabs)/crearEmpresa") },
          { icon: "business", label: "Empresas", onPress: ir("/(tabs)/listarEmpresas"), color: "#0EA5E9" },
          { icon: "people", label: "Usuarios", onPress: ir("/(tabs)/usuarios"), color: "#8B5CF6" },
          { icon: "person", label: "Mi perfil", onPress: ir("/perfil"), color: "#64748B" },
        ];
      default:
        return [
          { icon: "search", label: "Buscar viajes", onPress: ir("/(tabs)/viajes") },
          { icon: "ticket", label: "Mis reservas", onPress: ir("/(tabs)/reserva"), color: success },
          { icon: "person", label: "Mi perfil", onPress: ir("/perfil"), color: "#64748B" },
        ];
    }
  })();

  const handleSearch = (params: { origen: string; destino: string; fecha: string }) => {
    router.push({ pathname: "/(tabs)/viajes", params });
  };

  const tieneResumen = !!resumen && resumen.stats.length > 0;
  const tituloLista =
    rol === "cliente" ? "Tus próximos viajes" : rol === "chofer" ? "Tus próximos viajes" : "Próximos viajes";
  const vacio =
    rol === "cliente"
      ? "No tenés viajes próximos. ¡Buscá tu próximo destino!"
      : rol === "chofer"
        ? "No tenés viajes asignados próximamente."
        : "No hay viajes programados.";
  const verTodo =
    rol === "cliente" ? "/(tabs)/reserva" : rol === "chofer" ? "/(tabs)/choferViajes" : "/(tabs)/listarViajes";

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: background }}
      contentContainerStyle={{ paddingBottom: 32 }}
      showsVerticalScrollIndicator={false}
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
      <HeaderBand style={styles.band}>
        <Text style={[styles.rol, { color: headerText }]}>{ETIQUETA_ROL[rol]}</Text>
      </HeaderBand>

      <View style={styles.overlap}>
        {rol === "cliente" ? (
          <Card style={styles.card}>
            <Text style={[styles.cardTitle, { color: text }]}>¿A dónde viajás?</Text>
            <SearchForm onSearch={handleSearch} />
          </Card>
        ) : (
          (tieneResumen || cargando) && (
            <Card style={styles.card}>
              <Text style={[styles.cardKicker, { color: textSecondary }]}>Resumen</Text>
              {cargando && !resumen ? (
                <ActivityIndicator color={primary} style={{ paddingVertical: 18 }} />
              ) : (
                <View style={styles.stats}>
                  {resumen!.stats.map((s) => (
                    <StatTile key={s.label} label={s.label} value={s.value} icon={s.icon} color={s.color} />
                  ))}
                </View>
              )}
            </Card>
          )
        )}

        <Card style={styles.card}>
          <QuickActions items={acciones} />
        </Card>

        {rol !== "admin" && (
          <View style={{ marginTop: 8 }}>
            <SectionHeader
              title={tituloLista}
              actionLabel="Ver todo"
              onAction={() => router.push(verTodo as any)}
              style={{ paddingHorizontal: 4 }}
            />
            {cargando && !resumen ? (
              <Card style={styles.card}>
                <ActivityIndicator color={primary} style={{ paddingVertical: 24 }} />
              </Card>
            ) : resumen && resumen.proximos.length > 0 ? (
              <View style={styles.lista}>
                {resumen.proximos.map((p, i) => (
                  <ProximoViaje key={p.key} item={p} destacado={i === 0} />
                ))}
              </View>
            ) : (
              <Card style={styles.card}>
                <Text style={[styles.vacio, { color: textSecondary }]}>{vacio}</Text>
              </Card>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

/** Viaje próximo: bloque de fecha grande, cuánto falta, ruta y hora. El primero va destacado. */
function ProximoViaje({ item, destacado }: { item: Resumen["proximos"][number]; destacado: boolean }) {
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const primary = useThemeColor({}, "primary");
  const surface = useThemeColor({}, "surface");
  const colores: Record<TonoFecha, string> = {
    primary,
    success: useThemeColor({}, "success"),
    warning: useThemeColor({}, "warning"),
    muted: textMuted,
  };
  const cuanto = faltan(item.fecha);

  return (
    <Pressable
      onPress={item.onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.viaje,
        { backgroundColor: surface, opacity: pressed ? 0.85 : 1 },
        destacado && { borderColor: primary, borderWidth: 2 },
      ]}
    >
      <FechaViaje fecha={item.fecha} tono="primary" />
      <View style={{ flex: 1 }}>
        <View style={styles.filaChips}>
          {!!cuanto && (
            <View style={[styles.chip, { backgroundColor: destacado ? primary : `${primary}18` }]}>
              <Text style={[styles.chipTexto, { color: destacado ? "#FFFFFF" : primary }]}>{cuanto}</Text>
            </View>
          )}
          {!!item.estado && (
            <View style={[styles.chip, { backgroundColor: `${colores[item.estado.tono]}18` }]}>
              <Text style={[styles.chipTexto, { color: colores[item.estado.tono] }]}>{item.estado.texto}</Text>
            </View>
          )}
        </View>
        <Text style={[styles.viajeRuta, { color: text }]} numberOfLines={2}>
          {item.title}
        </Text>
        <View style={styles.filaHora}>
          <Ionicons name="time-outline" size={14} color={textSecondary} />
          <Text style={[styles.viajeHora, { color: textSecondary }]}>{item.subtitle}</Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color={textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  lista: { gap: 10 },
  viaje: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "transparent",
    shadowColor: "#0F172A",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  filaChips: { flexDirection: "row", gap: 6, marginBottom: 4, flexWrap: "wrap" },
  chip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  chipTexto: { fontSize: 11, fontWeight: "800" },
  viajeRuta: { fontSize: 16, fontWeight: "800" },
  filaHora: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 },
  viajeHora: { fontSize: 13, fontWeight: "600" },
  band: { paddingBottom: 56 },
  rol: { fontSize: 14, fontWeight: "600", opacity: 0.9 },
  overlap: { marginTop: -44, paddingHorizontal: 16, gap: 14 },
  card: { borderRadius: 18 },
  cardTitle: { fontSize: 17, fontWeight: "800", marginBottom: 12 },
  cardKicker: { fontSize: 13, fontWeight: "700", marginBottom: 12, textTransform: "uppercase", letterSpacing: 0.6 },
  stats: { flexDirection: "row", gap: 12 },
  vacio: { padding: 20, fontSize: 14, fontWeight: "500", textAlign: "center", lineHeight: 20 },
});
