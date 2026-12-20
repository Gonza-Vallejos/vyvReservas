import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Platform, Alert } from "react-native";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { obtenerViajesPorEmpresa, eliminarViaje } from "../../services/viajeServices";
import { useAuth } from "../../context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import HeaderBand from "@/components/ui/HeaderBand";
import SearchBar from "@/components/ui/SearchBar";
import ChipGroup from "@/components/ui/ChipGroup";
import DateRangeFilter from "@/components/ui/DateRangeFilter";
import Card from "@/components/ui/Card";
import ListRow from "@/components/ui/ListRow";
import ActionBar, { Accion } from "@/components/ui/ActionBar";
import EmptyState from "@/components/ui/EmptyState";
import Fab from "@/components/ui/Fab";
import Button from "@/components/ui/Button";
import { formatDate, formatTime } from "@/utils/dateFormatter";
import { agruparPorDia, claveViaje, diaDe, etiquetaDia, formatPrecio, hoyISO } from "@/utils/fechas";

interface Viaje {
  id: number;
  origenLocalidad: string;
  destinoLocalidad: string;
  horarioSalida: string;
  fechaViaje: string;
  precio: number;
  MedioTransporte?: { nombre?: string; patente?: string; Empresa?: { nombre?: string } };
}

type Vista = "proximos" | "pasados" | "todos";

const ViajesEmpresa = () => {
  const { userInfo } = useAuth();

  if (!userInfo || !["usuarioEmpresa", "usuarioMostrador"].includes(userInfo.perfil)) {
    return <Redirect href="/(tabs)" />;
  }
  return <ViajesEmpresaContenido />;
};

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

const ViajesEmpresaContenido = () => {
  const { userInfo } = useAuth();
  const router = useRouter();
  // Solo el mostrador crea, edita y elimina viajes; el dueño los consulta.
  const esMostrador = userInfo?.perfil === "usuarioMostrador";
  const background = useThemeColor({}, "background");
  const headerText = useThemeColor({}, "headerText");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const primary = useThemeColor({}, "primary");

  const [viajes, setViajes] = useState<Viaje[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [vista, setVista] = useState<Vista>("proximos");
  const [rango, setRango] = useState<{ desde: string | null; hasta: string | null }>({ desde: null, hasta: null });

  const cargar = useCallback(async () => {
    if (!userInfo?.empresa_id) {
      setError("No se pudo obtener la empresa de tu usuario.");
      setCargando(false);
      return;
    }
    try {
      setError("");
      setViajes(await obtenerViajesPorEmpresa(userInfo.empresa_id));
    } catch {
      setError("No pudimos cargar los viajes. Revisá tu conexión.");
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

  const empresa = viajes[0]?.MedioTransporte?.Empresa?.nombre ?? "";
  const hoy = hoyISO();

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return viajes.filter((v) => {
      const dia = diaDe(v);
      if (vista === "proximos" && dia < hoy) return false;
      if (vista === "pasados" && dia >= hoy) return false;
      if (rango.desde && dia < rango.desde) return false;
      if (rango.hasta && dia > rango.hasta) return false;
      if (!texto) return true;
      return [
        String(v.id),
        formatDate(v.fechaViaje),
        formatTime(v.horarioSalida),
        v.origenLocalidad,
        v.destinoLocalidad,
        v.MedioTransporte?.nombre,
        v.MedioTransporte?.patente,
      ].some((c) => String(c ?? "").toLowerCase().includes(texto));
    });
  }, [viajes, busqueda, vista, rango, hoy]);

  const ordenados = useMemo(() => {
    const lista = [...filtrados].sort((a, b) => claveViaje(a).localeCompare(claveViaje(b)));
    // Pasados: el más reciente primero.
    return vista === "pasados" ? lista.reverse() : lista;
  }, [filtrados, vista]);

  const grupos = useMemo(() => agruparPorDia(ordenados, (v) => diaDe(v)), [ordenados]);

  const cuenta = useMemo(
    () => ({
      proximos: viajes.filter((v) => diaDe(v) >= hoy).length,
      pasados: viajes.filter((v) => diaDe(v) < hoy).length,
    }),
    [viajes, hoy]
  );

  const confirmarEliminar = (viaje: Viaje) => {
    const mensaje = `${viaje.origenLocalidad} → ${viaje.destinoLocalidad}, ${formatDate(viaje.fechaViaje)}`;
    if (Platform.OS === "web") {
      if (window.confirm(`¿Eliminar este viaje?\n${mensaje}`)) eliminar(viaje.id);
      return;
    }
    Alert.alert("¿Eliminar este viaje?", mensaje, [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: () => eliminar(viaje.id) },
    ]);
  };

  const eliminar = async (id: number) => {
    try {
      await eliminarViaje(id);
      setViajes((prev) => prev.filter((v) => v.id !== id));
      avisar("Viaje eliminado");
    } catch (e: any) {
      avisar("No se pudo eliminar", e?.response?.data?.message || "Intentá de nuevo.");
    }
  };

  const accionesDe = (v: Viaje, pasado: boolean): Accion[] => {
    const acciones: Accion[] = [
      {
        icon: "people-outline",
        label: "Reservas",
        onPress: () => router.push({ pathname: "/pantallas/listarReservasPorViaje", params: { id: v.id } }),
      },
      {
        icon: "map-outline",
        label: "Recorrido",
        onPress: () =>
          router.push({
            pathname: "/pantallas/recorridoViaje" as any,
            params: { id: String(v.id), origen: v.origenLocalidad, destino: v.destinoLocalidad },
          }),
      },
    ];
    if (!pasado && esMostrador) {
      acciones.push(
        {
          icon: "create-outline",
          label: "Editar",
          onPress: () => router.push({ pathname: "/pantallas/editarViaje", params: { id: v.id } }),
        },
        { icon: "trash-outline", label: "Eliminar", onPress: () => confirmarEliminar(v), peligro: true }
      );
    }
    return acciones;
  };

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: esMostrador ? 110 : 32 }}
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
          {!!empresa && <Text style={[styles.kicker, { color: headerText }]}>{empresa}</Text>}
          <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder="Buscar por ciudad, transporte o patente" onHeader />
        </HeaderBand>

        <View style={styles.filtros}>
          <ChipGroup<Vista>
            value={vista}
            onChange={setVista}
            options={[
              { key: "proximos", label: "Próximos", count: cuenta.proximos },
              { key: "pasados", label: "Pasados", count: cuenta.pasados },
              { key: "todos", label: "Todos" },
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
            icon="bus-outline"
            title={busqueda || rango.desde || rango.hasta ? "Sin resultados" : vista === "pasados" ? "Sin viajes pasados" : "No hay viajes próximos"}
            description={
              busqueda || rango.desde || rango.hasta
                ? "Probá con otra búsqueda o quitá el filtro de fechas."
                : esMostrador
                  ? "Tocá “Nuevo viaje” para programar una salida."
                  : "Los viajes que programe el mostrador van a aparecer acá."
            }
          />
        ) : (
          grupos.map((g) => (
            <View key={g.dia} style={styles.grupo}>
              <Text style={[styles.dia, { color: textSecondary }]}>{etiquetaDia(g.dia)}</Text>
              {g.items.map((v) => {
                const pasado = diaDe(v) < hoy;
                return (
                  <Card key={v.id} padded={false} style={[styles.card, pasado && { opacity: 0.75 }] as any}>
                    <ListRow
                      icon="bus"
                      iconColor={pasado ? textMuted : primary}
                      title={`${v.origenLocalidad} → ${v.destinoLocalidad}`}
                      subtitle={`${formatTime(v.horarioSalida)} hs · ${v.MedioTransporte?.nombre ?? "Sin transporte"}`}
                      meta={v.MedioTransporte?.patente ? `Patente ${v.MedioTransporte.patente}` : undefined}
                      right={formatPrecio(v.precio)}
                      rightSub="por pasajero"
                      showChevron={false}
                      last
                    />
                    <ActionBar acciones={accionesDe(v, pasado)} />
                  </Card>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>

      {esMostrador && <Fab label="Nuevo viaje" onPress={() => router.push({ pathname: "/pantallas/crearViaje" })} />}
    </View>
  );
};

const styles = StyleSheet.create({
  kicker: { fontSize: 13, fontWeight: "600", opacity: 0.9, marginBottom: 10 },
  filtros: { paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  grupo: { paddingHorizontal: 16, marginTop: 18, gap: 10 },
  dia: { fontSize: 13, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, marginLeft: 4 },
  card: { borderRadius: 16 },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});

export default ViajesEmpresa;
