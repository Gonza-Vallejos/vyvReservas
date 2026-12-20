import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Pressable } from "react-native";
import { Redirect, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { obtenerReservasPorEmpresa } from "../../services/reservaService";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import HeaderBand from "@/components/ui/HeaderBand";
import SearchBar from "@/components/ui/SearchBar";
import ChipGroup from "@/components/ui/ChipGroup";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import Button from "@/components/ui/Button";
import { formatDate, formatTime } from "@/utils/dateFormatter";
import { agruparPorDia, claveViaje, diaDe, etiquetaDia, formatPrecio, hoyISO } from "@/utils/fechas";

interface Pasajero {
  id?: number;
  nombre?: string;
  apellido?: string;
  dni?: number | string;
  ubicacionOrigen?: string;
  ubicacionDestino?: string;
  numeroAsiento?: number;
}

interface Reserva {
  id: number;
  fechaReserva: string;
  viajes_id: number;
  pagado?: boolean;
  Viaje?: {
    origenLocalidad?: string;
    destinoLocalidad?: string;
    fechaViaje?: string;
    horarioSalida?: string;
    precio?: number;
    MedioTransporte?: { nombre?: string; patente?: string; marca?: string; cantLugares?: number; Empresa?: { nombre?: string } };
  };
  Pasajeros?: Pasajero[];
  Usuario?: { nombre?: string; apellido?: string; email?: string; telefono?: string };
}

type Vista = "proximas" | "sinPagar" | "pasadas" | "todas";

const ListarReservas = () => {
  const { userInfo } = useAuth();

  if (!userInfo || !["usuarioEmpresa", "usuarioMostrador"].includes(userInfo.perfil)) {
    return <Redirect href="/(tabs)" />;
  }
  return <ListarReservasContenido />;
};

const nombreCliente = (r: Reserva) =>
  [r.Usuario?.nombre, r.Usuario?.apellido].filter(Boolean).join(" ") || "Venta en mostrador";

const ListarReservasContenido = () => {
  const { userInfo } = useAuth();
  const background = useThemeColor({}, "background");
  const headerText = useThemeColor({}, "headerText");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const primary = useThemeColor({}, "primary");
  const border = useThemeColor({}, "borderSubtle");
  const surfaceElevated = useThemeColor({}, "surfaceElevated");

  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [vista, setVista] = useState<Vista>("proximas");
  const [rango, setRango] = useState<{ desde: string | null; hasta: string | null }>({ desde: null, hasta: null });
  const [abierta, setAbierta] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    if (!userInfo?.empresa_id) {
      setError("No se pudo obtener la empresa de tu usuario.");
      setCargando(false);
      return;
    }
    try {
      setError("");
      const data = await obtenerReservasPorEmpresa(userInfo.empresa_id);
      setReservas(Array.isArray(data) ? data : []);
    } catch {
      setError("No pudimos cargar las reservas. Revisá tu conexión.");
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, [userInfo?.empresa_id]);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const hoy = hoyISO();

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return reservas.filter((r) => {
      const dia = diaDe(r.Viaje);
      if (vista === "proximas" && dia < hoy) return false;
      if (vista === "pasadas" && dia >= hoy) return false;
      if (vista === "sinPagar" && (r.pagado || dia < hoy)) return false;
      if (rango.desde && dia < rango.desde) return false;
      if (rango.hasta && dia > rango.hasta) return false;
      if (!texto) return true;
      const campos = [
        String(r.id),
        nombreCliente(r),
        r.Usuario?.email,
        r.Viaje?.origenLocalidad,
        r.Viaje?.destinoLocalidad,
        formatDate(r.Viaje?.fechaViaje),
        r.Viaje?.MedioTransporte?.nombre,
        r.Viaje?.MedioTransporte?.patente,
        ...(r.Pasajeros ?? []).flatMap((p) => [p.nombre, p.apellido, String(p.dni ?? "")]),
      ];
      return campos.some((c) => String(c ?? "").toLowerCase().includes(texto));
    });
  }, [reservas, busqueda, vista, rango, hoy]);

  const grupos = useMemo(() => {
    const lista = [...filtradas].sort((a, b) => claveViaje(a.Viaje).localeCompare(claveViaje(b.Viaje)));
    if (vista === "pasadas") lista.reverse();
    return agruparPorDia(lista, (r) => diaDe(r.Viaje));
  }, [filtradas, vista]);

  const cuenta = useMemo(() => {
    const proximas = reservas.filter((r) => diaDe(r.Viaje) >= hoy);
    return {
      proximas: proximas.length,
      sinPagar: proximas.filter((r) => !r.pagado).length,
      pasadas: reservas.length - proximas.length,
    };
  }, [reservas, hoy]);

  const Detalle = ({ icon, label, value }: { icon: any; label: string; value?: string | number }) =>
    value === undefined || value === null || value === "" ? null : (
      <View style={styles.detalleFila}>
        <Ionicons name={icon} size={15} color={textMuted} />
        <Text style={[styles.detalleLabel, { color: textMuted }]}>{label}</Text>
        <Text style={[styles.detalleValor, { color: text }]} numberOfLines={2}>
          {value}
        </Text>
      </View>
    );

  const renderReserva = (r: Reserva) => {
    const abiertaEsta = abierta === r.id;
    const pasajeros = r.Pasajeros ?? [];
    const t = r.Viaje?.MedioTransporte;
    return (
      <Card key={r.id} padded={false} style={styles.card}>
        <Pressable
          onPress={() => setAbierta(abiertaEsta ? null : r.id)}
          accessibilityRole="button"
          accessibilityState={{ expanded: abiertaEsta }}
          accessibilityLabel={`Reserva ${r.id} de ${nombreCliente(r)}`}
          style={({ pressed }) => [styles.cabecera, pressed && { backgroundColor: surfaceElevated }]}
        >
          <View style={[styles.avatar, { backgroundColor: `${primary}1A` }]}>
            <Text style={[styles.avatarTexto, { color: primary }]}>{pasajeros.length || 1}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.titulo, { color: text }]} numberOfLines={1}>
              {nombreCliente(r)}
            </Text>
            <Text style={[styles.subtitulo, { color: textSecondary }]} numberOfLines={1}>
              {r.Viaje?.origenLocalidad} → {r.Viaje?.destinoLocalidad} · {formatTime(r.Viaje?.horarioSalida)} hs
            </Text>
            <Text style={[styles.meta, { color: textMuted }]} numberOfLines={1}>
              Reserva #{r.id} · {pasajeros.length} pasajero{pasajeros.length === 1 ? "" : "s"}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end", gap: 6 }}>
            <Badge variant={r.pagado ? "success" : "warning"} size="sm">
              {r.pagado ? "Pagada" : "Sin pagar"}
            </Badge>
            <Ionicons name={abiertaEsta ? "chevron-up" : "chevron-down"} size={18} color={textMuted} />
          </View>
        </Pressable>

        {abiertaEsta && (
          <View style={[styles.detalle, { borderTopColor: border }]}>
            <Text style={[styles.seccion, { color: textSecondary }]}>Pasajeros</Text>
            {pasajeros.length === 0 ? (
              <Text style={[styles.vacio, { color: textMuted }]}>Esta reserva no tiene pasajeros activos.</Text>
            ) : (
              pasajeros.map((p, i) => (
                <View key={p.id ?? i} style={[styles.pasajero, { backgroundColor: surfaceElevated }]}>
                  <Text style={[styles.pasajeroNombre, { color: text }]}>
                    {p.nombre} {p.apellido}
                    {p.numeroAsiento ? `  ·  Asiento ${p.numeroAsiento}` : ""}
                  </Text>
                  <Detalle icon="card-outline" label="DNI" value={p.dni} />
                  <Detalle icon="arrow-up-circle-outline" label="Sube en" value={p.ubicacionOrigen} />
                  <Detalle icon="arrow-down-circle-outline" label="Baja en" value={p.ubicacionDestino} />
                </View>
              ))
            )}

            <Text style={[styles.seccion, { color: textSecondary }]}>Contacto</Text>
            <Detalle icon="person-outline" label="Cliente" value={nombreCliente(r)} />
            <Detalle icon="mail-outline" label="Email" value={r.Usuario?.email} />
            <Detalle icon="call-outline" label="Teléfono" value={r.Usuario?.telefono} />

            <Text style={[styles.seccion, { color: textSecondary }]}>Viaje</Text>
            <Detalle icon="calendar-outline" label="Fecha" value={`${formatDate(r.Viaje?.fechaViaje)} · ${formatTime(r.Viaje?.horarioSalida)} hs`} />
            <Detalle icon="pricetag-outline" label="Precio" value={`${formatPrecio(r.Viaje?.precio)} por pasajero`} />
            <Detalle icon="bus-outline" label="Transporte" value={[t?.nombre, t?.marca, t?.patente].filter(Boolean).join(" · ")} />
            <Detalle icon="time-outline" label="Reservada" value={formatDate(r.fechaReserva)} />
          </View>
        )}
      </Card>
    );
  };

  const hayFiltro = !!(busqueda || rango.desde || rango.hasta);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: background }}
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
        <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder="Buscar cliente, pasajero, DNI o ciudad" onHeader />
      </HeaderBand>

      <View style={styles.filtros}>
        <ChipGroup<Vista>
          value={vista}
          onChange={setVista}
          options={[
            { key: "proximas", label: "Próximas", count: cuenta.proximas },
            { key: "sinPagar", label: "Sin pagar", count: cuenta.sinPagar },
            { key: "pasadas", label: "Pasadas", count: cuenta.pasadas },
            { key: "todas", label: "Todas" },
          ]}
        />
        <DateRangeFilter desde={rango.desde} hasta={rango.hasta} onChange={setRango} />
      </View>

      {cargando ? (
        <ActivityIndicator size="large" color={primary} style={{ marginTop: 48 }} />
      ) : error ? (
        <View style={styles.centro}>
          <EmptyState icon="cloud-offline-outline" title="Algo salió mal" description={error} />
          <Button variant="primary" size="md" onPress={() => { setCargando(true); cargar(); }}>
            Reintentar
          </Button>
        </View>
      ) : grupos.length === 0 ? (
        <EmptyState
          icon="ticket-outline"
          title={hayFiltro ? "Sin resultados" : vista === "sinPagar" ? "Todo cobrado" : "No hay reservas"}
          description={
            hayFiltro
              ? "Probá con otra búsqueda o quitá el filtro de fechas."
              : vista === "sinPagar"
                ? "No hay reservas próximas pendientes de pago."
                : "Cuando tus clientes reserven, las vas a ver acá."
          }
        />
      ) : (
        grupos.map((g) => (
          <View key={g.dia} style={styles.grupo}>
            <Text style={[styles.dia, { color: textSecondary }]}>{etiquetaDia(g.dia)}</Text>
            {g.items.map(renderReserva)}
          </View>
        ))
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  filtros: { paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  grupo: { paddingHorizontal: 16, marginTop: 18, gap: 10 },
  dia: { fontSize: 13, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, marginLeft: 4 },
  card: { borderRadius: 16 },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  avatarTexto: { fontSize: 16, fontWeight: "900" },
  titulo: { fontSize: 15, fontWeight: "800" },
  subtitulo: { fontSize: 13, fontWeight: "500", marginTop: 2 },
  meta: { fontSize: 12, fontWeight: "500", marginTop: 2 },
  detalle: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingBottom: 14 },
  seccion: { fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, marginTop: 14, marginBottom: 6 },
  pasajero: { borderRadius: 12, padding: 10, marginBottom: 8 },
  pasajeroNombre: { fontSize: 14, fontWeight: "800", marginBottom: 4 },
  detalleFila: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingVertical: 3 },
  detalleLabel: { fontSize: 13, fontWeight: "600", width: 78 },
  detalleValor: { flex: 1, fontSize: 13, fontWeight: "600" },
  vacio: { fontSize: 13, fontWeight: "500" },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});

export default ListarReservas;
