import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Pressable, Alert, Platform } from "react-native";
import { Redirect, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { obtenerUsuariosPorEmpresa, actualizarPerfil, eliminarUsuario } from "../../services/usuarioService";
import { useAuth } from "../../context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import HeaderBand from "@/components/ui/HeaderBand";
import SearchBar from "@/components/ui/SearchBar";
import ChipGroup from "@/components/ui/ChipGroup";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import Button from "@/components/ui/Button";

interface Usuario {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
  telefono: string;
  email: string;
  usuario: string;
  perfil_id: number;
}

const MOSTRADOR = 3;
const CHOFER = 4;
const nombreRol = (id: number) => (id === MOSTRADOR ? "Mostrador" : id === CHOFER ? "Chofer" : "Otro");

type Vista = "todos" | "mostrador" | "chofer";

export default function UsuarioScreen() {
  const { userInfo } = useAuth();

  if (!userInfo || !["usuarioEmpresa", "usuarioMostrador"].includes(userInfo.perfil)) {
    return <Redirect href="/(tabs)" />;
  }
  return <UsuarioScreenContenido />;
}

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

function UsuarioScreenContenido() {
  const { userInfo } = useAuth();
  const esDueno = userInfo?.perfil === "usuarioEmpresa";

  const background = useThemeColor({}, "background");
  const headerText = useThemeColor({}, "headerText");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const primary = useThemeColor({}, "primary");
  const border = useThemeColor({}, "borderSubtle");
  const surfaceElevated = useThemeColor({}, "surfaceElevated");
  const errorColor = useThemeColor({}, "error");

  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [vista, setVista] = useState<Vista>("todos");
  const [abierto, setAbierto] = useState<number | null>(null);
  const [cambiando, setCambiando] = useState<number | null>(null);

  const cargar = useCallback(async () => {
    if (!userInfo?.empresa_id) {
      setError("No se pudo obtener la empresa de tu usuario.");
      setCargando(false);
      return;
    }
    try {
      setError("");
      const data = await obtenerUsuariosPorEmpresa(userInfo.empresa_id);
      // El dueño ve mostradores y choferes; el mostrador, solo choferes.
      const visibles = (Array.isArray(data) ? data : []).filter((u: Usuario) =>
        esDueno ? u.perfil_id === MOSTRADOR || u.perfil_id === CHOFER : u.perfil_id === CHOFER
      );
      setUsuarios(visibles);
    } catch {
      setError("No pudimos cargar los empleados. Revisá tu conexión.");
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, [userInfo?.empresa_id, esDueno]);

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return usuarios.filter((u) => {
      if (vista === "mostrador" && u.perfil_id !== MOSTRADOR) return false;
      if (vista === "chofer" && u.perfil_id !== CHOFER) return false;
      if (!texto) return true;
      return [u.nombre, u.apellido, u.usuario, u.email, u.dni].some((c) => String(c ?? "").toLowerCase().includes(texto));
    });
  }, [usuarios, busqueda, vista]);

  const cambiarRol = async (u: Usuario, perfilId: number) => {
    if (u.perfil_id === perfilId) return;
    setCambiando(u.id);
    try {
      await actualizarPerfil(u.id, perfilId);
      setUsuarios((prev) => prev.map((x) => (x.id === u.id ? { ...x, perfil_id: perfilId } : x)));
    } catch (e: any) {
      avisar("No se pudo cambiar el rol", e?.response?.data?.message || "Intentá de nuevo.");
    } finally {
      setCambiando(null);
    }
  };

  const confirmarEliminar = (u: Usuario) => {
    const mensaje = `${u.nombre} ${u.apellido} ya no va a poder ingresar.`;
    const eliminar = async () => {
      try {
        await eliminarUsuario(u.id);
        setUsuarios((prev) => prev.filter((x) => x.id !== u.id));
        avisar("Empleado eliminado");
      } catch (e: any) {
        avisar("No se pudo eliminar", e?.response?.data?.message || "Intentá de nuevo.");
      }
    };
    if (Platform.OS === "web") {
      if (window.confirm(`¿Eliminar a este empleado?\n${mensaje}`)) eliminar();
      return;
    }
    Alert.alert("¿Eliminar a este empleado?", mensaje, [
      { text: "Cancelar", style: "cancel" },
      { text: "Eliminar", style: "destructive", onPress: eliminar },
    ]);
  };

  const Dato = ({ icon, value }: { icon: any; value?: string }) =>
    value ? (
      <View style={styles.dato}>
        <Ionicons name={icon} size={15} color={textMuted} />
        <Text style={[styles.datoTexto, { color: text }]} selectable>
          {value}
        </Text>
      </View>
    ) : null;

  const renderUsuario = (u: Usuario) => {
    const abiertoEste = abierto === u.id;
    const iniciales = `${(u.nombre || "?").charAt(0)}${(u.apellido || "").charAt(0)}`.toUpperCase();
    return (
      <Card key={u.id} padded={false} style={styles.card}>
        <Pressable
          onPress={() => setAbierto(abiertoEste ? null : u.id)}
          accessibilityRole="button"
          accessibilityState={{ expanded: abiertoEste }}
          style={({ pressed }) => [styles.cabecera, pressed && { backgroundColor: surfaceElevated }]}
        >
          <View style={[styles.avatar, { backgroundColor: `${primary}1A` }]}>
            <Text style={[styles.iniciales, { color: primary }]}>{iniciales}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.nombre, { color: text }]} numberOfLines={1}>
              {u.nombre} {u.apellido}
            </Text>
            <Text style={[styles.usuario, { color: textSecondary }]} numberOfLines={1}>
              @{u.usuario}
            </Text>
          </View>
          <Badge variant={u.perfil_id === CHOFER ? "warning" : "accent"} size="sm">
            {nombreRol(u.perfil_id)}
          </Badge>
          <Ionicons name={abiertoEste ? "chevron-up" : "chevron-down"} size={18} color={textMuted} />
        </Pressable>

        {abiertoEste && (
          <View style={[styles.detalle, { borderTopColor: border }]}>
            <Dato icon="card-outline" value={u.dni ? `DNI ${u.dni}` : undefined} />
            <Dato icon="call-outline" value={u.telefono} />
            <Dato icon="mail-outline" value={u.email} />

            {esDueno && (
              <>
                <Text style={[styles.seccion, { color: textSecondary }]}>Rol</Text>
                <View style={[styles.segmento, { backgroundColor: surfaceElevated }]}>
                  {[MOSTRADOR, CHOFER].map((rol) => {
                    const activo = u.perfil_id === rol;
                    return (
                      <Pressable
                        key={rol}
                        onPress={() => cambiarRol(u, rol)}
                        disabled={cambiando === u.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: activo }}
                        style={[styles.segmentoBtn, activo && { backgroundColor: primary }]}
                      >
                        <Text style={[styles.segmentoTexto, { color: activo ? "#FFFFFF" : textSecondary }]}>
                          {nombreRol(rol)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable
                  onPress={() => confirmarEliminar(u)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.eliminar, pressed && { opacity: 0.6 }]}
                >
                  <Ionicons name="trash-outline" size={17} color={errorColor} />
                  <Text style={[styles.eliminarTexto, { color: errorColor }]}>Eliminar empleado</Text>
                </Pressable>
              </>
            )}
          </View>
        )}
      </Card>
    );
  };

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
        <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder="Buscar por nombre, usuario o DNI" onHeader />
      </HeaderBand>

      {esDueno && (
        <View style={styles.filtros}>
          <ChipGroup<Vista>
            value={vista}
            onChange={setVista}
            options={[
              { key: "todos", label: "Todos", count: usuarios.length },
              { key: "mostrador", label: "Mostrador", count: usuarios.filter((u) => u.perfil_id === MOSTRADOR).length },
              { key: "chofer", label: "Choferes", count: usuarios.filter((u) => u.perfil_id === CHOFER).length },
            ]}
          />
        </View>
      )}

      <View style={styles.lista}>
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
            icon="people-outline"
            title={busqueda ? "Sin resultados" : "No hay empleados"}
            description={busqueda ? "Probá con otra búsqueda." : "Los choferes y empleados de mostrador de tu empresa aparecen acá."}
          />
        ) : (
          filtrados.map(renderUsuario)
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  filtros: { paddingHorizontal: 16, paddingTop: 14 },
  lista: { paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  card: { borderRadius: 16 },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  iniciales: { fontSize: 15, fontWeight: "900" },
  nombre: { fontSize: 15, fontWeight: "800" },
  usuario: { fontSize: 13, fontWeight: "500", marginTop: 2 },
  detalle: { borderTopWidth: StyleSheet.hairlineWidth, padding: 14, gap: 4 },
  dato: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 3 },
  datoTexto: { fontSize: 14, fontWeight: "600", flex: 1 },
  seccion: { fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, marginTop: 12, marginBottom: 6 },
  segmento: { flexDirection: "row", borderRadius: 12, padding: 4, gap: 4 },
  segmentoBtn: { flex: 1, borderRadius: 9, paddingVertical: 9, alignItems: "center" },
  segmentoTexto: { fontSize: 14, fontWeight: "800" },
  eliminar: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12, marginTop: 6 },
  eliminarTexto: { fontSize: 14, fontWeight: "800" },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});
