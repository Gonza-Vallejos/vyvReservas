import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Alert, Platform, Linking } from "react-native";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { ActionBar, Button, Card, EmptyState, Fab, HeaderBand, ListRow, SearchBar } from "@/components/ui";
import type { Accion } from "@/components/ui";
import { obtenerEmpresas, eliminarEmpresa } from "@/services/empresaService";
import { obtenerLocalidades, obtenerProvincias } from "@/services/viajeServices";

interface Empresa {
  id: number;
  nombre: string;
  direccion?: string;
  cuit?: string | number;
  telefono?: string | number;
  email?: string;
  localidad_id?: number;
}

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

export default function ListarEmpresas() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (userInfo?.perfil !== "usuarioAdministrador") return <Redirect href="/(tabs)" />;
  return <ListarEmpresasContenido />;
}

function ListarEmpresasContenido() {
  const router = useRouter();
  const background = useThemeColor({}, "background");
  const headerText = useThemeColor({}, "headerText");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");
  const borderSubtle = useThemeColor({}, "borderSubtle");

  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [ubicacion, setUbicacion] = useState<Record<number, string>>({});
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [abierta, setAbierta] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    try {
      setError("");
      const data = await obtenerEmpresas();
      setEmpresas(Array.isArray(data) ? data : []);
      // Localidades y provincias en dos pedidos (antes eran dos por empresa).
      const [locs, provs] = await Promise.all([obtenerLocalidades().catch(() => []), obtenerProvincias().catch(() => [])]);
      const provPorId = new Map<number, string>((provs as any[]).map((p) => [p.id, p.nombre]));
      const mapa: Record<number, string> = {};
      (locs as any[]).forEach((l) => {
        const prov = provPorId.get(l.provincia_id);
        mapa[l.id] = prov ? `${l.nombre}, ${prov}` : l.nombre;
      });
      setUbicacion(mapa);
    } catch {
      setError("No pudimos cargar las empresas. Revisá tu conexión.");
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const visibles = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    return [...empresas]
      .sort((a, b) => String(a.nombre ?? "").localeCompare(String(b.nombre ?? "")))
      .filter(
        (e) =>
          !t ||
          [e.nombre, e.cuit, e.email, e.telefono, e.localidad_id ? ubicacion[e.localidad_id] : ""].some((c) =>
            String(c ?? "").toLowerCase().includes(t)
          )
      );
  }, [empresas, busqueda, ubicacion]);

  const eliminar = async (e: Empresa) => {
    try {
      await eliminarEmpresa(e.id);
      setEmpresas((prev) => prev.filter((x) => x.id !== e.id));
      avisar("Empresa eliminada");
    } catch (err: any) {
      avisar("No se pudo eliminar", err?.response?.data?.message || "Intentá de nuevo.");
    }
  };

  const confirmarEliminar = (e: Empresa) => {
    const mensaje = `${e.nombre}. Esta acción no se puede deshacer.`;
    if (Platform.OS === "web") {
      if (window.confirm(`¿Eliminar la empresa?\n${mensaje}`)) eliminar(e);
      return;
    }
    Alert.alert("¿Eliminar la empresa?", mensaje, [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: () => eliminar(e) },
    ]);
  };

  const accionesDe = (e: Empresa): Accion[] => {
    const tel = String(e.telefono ?? "").replace(/\D/g, "");
    const acciones: Accion[] = [];
    if (tel) acciones.push({ icon: "call-outline", label: "Llamar", onPress: () => Linking.openURL(`tel:${tel}`) });
    if (e.email) acciones.push({ icon: "mail-outline", label: "Email", onPress: () => Linking.openURL(`mailto:${e.email}`) });
    acciones.push({ icon: "trash-outline", label: "Eliminar", onPress: () => confirmarEliminar(e), peligro: true });
    return acciones;
  };

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 110 }}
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
          <Text style={[styles.kicker, { color: headerText }]}>
            {cargando ? "Empresas" : `${empresas.length} ${empresas.length === 1 ? "empresa" : "empresas"}`}
          </Text>
          <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder="Buscar por nombre, CUIT o localidad" onHeader />
        </HeaderBand>

        <View style={styles.lista}>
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
              icon="business-outline"
              title={busqueda ? "Sin resultados" : "Todavía no hay empresas"}
              description={busqueda ? "Probá con otra búsqueda." : "Tocá “Nueva empresa” para dar de alta la primera."}
            />
          ) : (
            visibles.map((e) => {
              const expandida = abierta === e.id;
              const lugar = e.localidad_id ? ubicacion[e.localidad_id] : undefined;
              return (
                <Card key={e.id} padded={false} style={styles.card}>
                  <ListRow
                    icon="business"
                    iconColor={primary}
                    title={e.nombre}
                    subtitle={lugar ?? (e.cuit ? `CUIT ${e.cuit}` : undefined)}
                    onPress={() => setAbierta(expandida ? null : e.id)}
                    accessibilityLabel={`${e.nombre}, ${expandida ? "ocultar" : "ver"} detalles`}
                    last
                  />
                  {expandida && (
                    <>
                      <View style={[styles.detalle, { borderTopColor: borderSubtle }]}>
                        <Dato etiqueta="CUIT" valor={e.cuit} color={text} sub={textSecondary} />
                        <Dato etiqueta="Dirección" valor={e.direccion} color={text} sub={textSecondary} />
                        <Dato etiqueta="Teléfono" valor={e.telefono} color={text} sub={textSecondary} />
                        <Dato etiqueta="Email" valor={e.email} color={text} sub={textSecondary} />
                      </View>
                      <ActionBar acciones={accionesDe(e)} />
                    </>
                  )}
                </Card>
              );
            })
          )}
        </View>
      </ScrollView>

      <Fab label="Nueva empresa" onPress={() => router.navigate("/(tabs)/crearEmpresa")} />
    </View>
  );
}

function Dato({ etiqueta, valor, color, sub }: { etiqueta: string; valor: unknown; color: string; sub: string }) {
  return (
    <View style={styles.dato}>
      <Text style={[styles.datoEtiqueta, { color: sub }]}>{etiqueta}</Text>
      <Text style={[styles.datoValor, { color }]} selectable>
        {valor != null && String(valor) !== "" ? String(valor) : "—"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 13, fontWeight: "600", opacity: 0.9, marginBottom: 10 },
  lista: { paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  card: { borderRadius: 16 },
  detalle: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, gap: 10 },
  dato: { flexDirection: "row", justifyContent: "space-between", gap: 16 },
  datoEtiqueta: { fontSize: 13, fontWeight: "600" },
  datoValor: { fontSize: 14, fontWeight: "600", flexShrink: 1, textAlign: "right" },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});
