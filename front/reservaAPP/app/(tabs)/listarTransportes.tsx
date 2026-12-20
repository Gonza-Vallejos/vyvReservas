import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Alert, Platform } from "react-native";
import { Redirect, router, useFocusEffect } from "expo-router";
import { obtenerTransportePorEmpresa, eliminarTransporte } from "../../services/transporteService";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import HeaderBand from "@/components/ui/HeaderBand";
import SearchBar from "@/components/ui/SearchBar";
import Card from "@/components/ui/Card";
import ListRow from "@/components/ui/ListRow";
import ActionBar from "@/components/ui/ActionBar";
import StatTile from "@/components/ui/StatTile";
import EmptyState from "@/components/ui/EmptyState";
import Button from "@/components/ui/Button";
import Fab from "@/components/ui/Fab";

interface MedioTransporte {
  id: number;
  nombre: string;
  patente: string;
  marca: string;
  cantLugares: number;
  Empresa?: { nombre?: string };
}

const ListarTransportes = () => {
  const { userInfo } = useAuth();

  if (!userInfo || !["usuarioEmpresa", "usuarioMostrador"].includes(userInfo.perfil)) {
    return <Redirect href="/(tabs)" />;
  }
  return <ListarTransportesContenido />;
};

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

const ListarTransportesContenido = () => {
  const { userInfo } = useAuth();
  // Solo el mostrador da de alta, edita y da de baja transportes; el dueño los consulta.
  const esMostrador = userInfo?.perfil === "usuarioMostrador";
  const background = useThemeColor({}, "background");
  const headerText = useThemeColor({}, "headerText");
  const primary = useThemeColor({}, "primary");
  const success = useThemeColor({}, "success");

  const [transportes, setTransportes] = useState<MedioTransporte[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");

  const cargar = useCallback(async () => {
    if (!userInfo?.empresa_id) {
      setError("No se pudo obtener la empresa de tu usuario.");
      setCargando(false);
      return;
    }
    try {
      setError("");
      setTransportes(await obtenerTransportePorEmpresa(userInfo.empresa_id));
    } catch {
      setError("No pudimos cargar los transportes. Revisá tu conexión.");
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

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return transportes;
    return transportes.filter((t) =>
      [t.nombre, t.marca, t.patente].some((c) => String(c ?? "").toLowerCase().includes(texto))
    );
  }, [transportes, busqueda]);

  const lugares = transportes.reduce((n, t) => n + (Number(t.cantLugares) || 0), 0);
  const empresa = transportes[0]?.Empresa?.nombre ?? "";

  const confirmarEliminar = (t: MedioTransporte) => {
    const mensaje = `${t.nombre} (${t.patente}) dejará de estar disponible para nuevos viajes.`;
    if (Platform.OS === "web") {
      if (window.confirm(`¿Dar de baja este transporte?\n${mensaje}`)) eliminar(t.id);
      return;
    }
    Alert.alert("¿Dar de baja este transporte?", mensaje, [
      { text: "Cancelar", style: "cancel" },
      { text: "Dar de baja", style: "destructive", onPress: () => eliminar(t.id) },
    ]);
  };

  const eliminar = async (id: number) => {
    try {
      await eliminarTransporte(id);
      setTransportes((prev) => prev.filter((t) => t.id !== id));
      avisar("Transporte dado de baja");
    } catch (e: any) {
      avisar("No se pudo dar de baja", e?.response?.data?.message || "Intentá de nuevo.");
    }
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
        <HeaderBand style={{ paddingBottom: 52 }}>
          {!!empresa && <Text style={[styles.kicker, { color: headerText }]}>{empresa}</Text>}
          <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder="Buscar por nombre, marca o patente" onHeader />
        </HeaderBand>

        <View style={styles.contenido}>
          <Card style={[styles.card, styles.resumen] as any}>
            <StatTile label="Unidades" value={transportes.length} icon="bus" color={primary} />
            <StatTile label="Asientos en total" value={lugares} icon="people" color={success} />
          </Card>

          {cargando ? (
            <ActivityIndicator size="large" color={primary} style={{ marginTop: 32 }} />
          ) : error ? (
            <View style={styles.centro}>
              <EmptyState icon="cloud-offline-outline" title="Algo salió mal" description={error} />
              <Button variant="primary" size="md" onPress={() => { setCargando(true); cargar(); }}>
                Reintentar
              </Button>
            </View>
          ) : filtrados.length === 0 ? (
            <EmptyState
              icon="bus-outline"
              title={busqueda ? "Sin resultados" : "Todavía no cargaste transportes"}
              description={
                busqueda
                  ? "Probá con otra búsqueda."
                  : esMostrador
                    ? "Tocá “Nuevo transporte” para agregar tu primera unidad."
                    : "Las unidades que cargue el mostrador van a aparecer acá."
              }
            />
          ) : (
            filtrados.map((t) => (
              <Card key={t.id} padded={false} style={styles.card}>
                <ListRow
                  icon="bus"
                  title={t.nombre}
                  subtitle={[t.marca, t.patente].filter(Boolean).join(" · ")}
                  right={String(t.cantLugares ?? "-")}
                  rightSub="lugares"
                  showChevron={false}
                  last
                />
                {esMostrador && (
                <ActionBar
                  acciones={[
                    {
                      icon: "create-outline",
                      label: "Editar",
                      onPress: () => router.push({ pathname: "/pantallas/editarTransporte", params: { id: t.id } }),
                    },
                    { icon: "trash-outline", label: "Dar de baja", onPress: () => confirmarEliminar(t), peligro: true },
                  ]}
                />
                )}
              </Card>
            ))
          )}
        </View>
      </ScrollView>

      {esMostrador && (
        <Fab label="Nuevo transporte" onPress={() => router.push({ pathname: "/pantallas/crearTransporte" })} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  kicker: { fontSize: 13, fontWeight: "600", opacity: 0.9, marginBottom: 10 },
  contenido: { marginTop: -38, paddingHorizontal: 16, gap: 12 },
  card: { borderRadius: 16 },
  resumen: { flexDirection: "row", gap: 12 },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});

export default ListarTransportes;
