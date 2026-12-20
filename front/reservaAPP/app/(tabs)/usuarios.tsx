import React, { useCallback, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, RefreshControl, ActivityIndicator, Alert, Platform } from "react-native";
import { Redirect, useFocusEffect } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { ActionBar, Badge, Button, Card, ChipGroup, EmptyState, HeaderBand, ListRow, SearchBar, SelectField } from "@/components/ui";
import type { Accion, BadgeVariant } from "@/components/ui";
import { obtenerUsuarios, actualizarPerfil, eliminarUsuario } from "@/services/usuarioService";
import {
  obtenerEmpresas,
  asociarUsuarioEmpresa,
  obtenerUsuarioEmpresaAsociado,
  desasociarUsuarioEmpresa,
} from "@/services/empresaService";

interface Usuario {
  id: number;
  nombre?: string;
  apellido?: string;
  dni?: string | number;
  telefono?: string | number;
  email?: string;
  usuario?: string;
  perfil_id: number;
}

/** Ids de perfil de la API (constants/permissions.js del backend). */
const PERFIL: Record<number, { nombre: string; variante: BadgeVariant }> = {
  1: { nombre: "Administrador", variante: "primary" },
  2: { nombre: "Cliente", variante: "success" },
  3: { nombre: "Mostrador", variante: "accent" },
  4: { nombre: "Chofer", variante: "warning" },
  5: { nombre: "Dueño de empresa", variante: "primary" },
};
/** Perfiles que se pueden asignar (la API no permite convertir a nadie en administrador). */
const ASIGNABLES = [2, 3, 4, 5];
/** Perfiles que trabajan para una empresa. */
const STAFF = [3, 4, 5];

type Filtro = "todos" | "1" | "2" | "3" | "4" | "5";

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

const confirmar = (titulo: string, mensaje: string, textoOk: string, onOk: () => void) => {
  if (Platform.OS === "web") {
    if (window.confirm(`${titulo}\n${mensaje}`)) onOk();
    return;
  }
  Alert.alert(titulo, mensaje, [
    { text: "Cancelar", style: "cancel" },
    { text: textoOk, style: "destructive", onPress: onOk },
  ]);
};

export default function Usuarios() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (userInfo?.perfil !== "usuarioAdministrador") return <Redirect href="/(tabs)" />;
  return <UsuariosContenido miId={Number(userInfo.id)} />;
}

function UsuariosContenido({ miId }: { miId: number }) {
  const background = useThemeColor({}, "background");
  const headerText = useThemeColor({}, "headerText");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const primary = useThemeColor({}, "primary");
  const errorColor = useThemeColor({}, "error");
  const borderSubtle = useThemeColor({}, "borderSubtle");

  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [empresas, setEmpresas] = useState<{ id: number; nombre: string }[]>([]);
  const [empresaDe, setEmpresaDe] = useState<Record<number, number | null>>({});
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [abierto, setAbierto] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [errorFila, setErrorFila] = useState<Record<number, string>>({});

  const cargar = useCallback(async () => {
    try {
      setError("");
      const [us, emps] = await Promise.all([obtenerUsuarios(), obtenerEmpresas().catch(() => [])]);
      setUsuarios(Array.isArray(us) ? us : []);
      setEmpresas(Array.isArray(emps) ? emps : []);
    } catch {
      setError("No pudimos cargar los usuarios. Revisá tu conexión.");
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

  const cuenta = useMemo(() => {
    const c: Record<number, number> = {};
    usuarios.forEach((u) => (c[u.perfil_id] = (c[u.perfil_id] ?? 0) + 1));
    return c;
  }, [usuarios]);

  const visibles = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    return usuarios
      .filter((u) => filtro === "todos" || String(u.perfil_id) === filtro)
      .filter(
        (u) => !t || [u.nombre, u.apellido, u.usuario, u.email, u.dni, u.id].some((c) => String(c ?? "").toLowerCase().includes(t))
      )
      .sort((a, b) => `${a.apellido ?? ""} ${a.nombre ?? ""}`.localeCompare(`${b.apellido ?? ""} ${b.nombre ?? ""}`));
  }, [usuarios, filtro, busqueda]);

  const abrir = async (u: Usuario) => {
    if (abierto === u.id) {
      setAbierto(null);
      return;
    }
    setAbierto(u.id);
    if (STAFF.includes(u.perfil_id) && !(u.id in empresaDe)) {
      const id = await obtenerUsuarioEmpresaAsociado(u.id).catch(() => null);
      setEmpresaDe((m) => ({ ...m, [u.id]: id }));
    }
  };

  const conOcupado = async (id: number, fn: () => Promise<void>) => {
    setOcupado(id);
    setErrorFila((m) => ({ ...m, [id]: "" }));
    try {
      await fn();
    } catch (err: any) {
      setErrorFila((m) => ({ ...m, [id]: err?.response?.data?.message || err?.response?.data?.errors?.[0]?.msg || "No se pudo guardar el cambio." }));
    } finally {
      setOcupado(null);
    }
  };

  const cambiarPerfil = (u: Usuario, perfilId: number) => {
    if (perfilId === u.perfil_id) return;
    conOcupado(u.id, async () => {
      await actualizarPerfil(u.id, perfilId);
      setUsuarios((l) => l.map((x) => (x.id === u.id ? { ...x, perfil_id: perfilId } : x)));
      if (STAFF.includes(perfilId) && !(u.id in empresaDe)) {
        const id = await obtenerUsuarioEmpresaAsociado(u.id).catch(() => null);
        setEmpresaDe((m) => ({ ...m, [u.id]: id }));
      }
    });
  };

  const asociar = (u: Usuario, empresaId: number) => {
    if (empresaId === empresaDe[u.id]) return;
    conOcupado(u.id, async () => {
      await asociarUsuarioEmpresa(u.id, empresaId);
      setEmpresaDe((m) => ({ ...m, [u.id]: empresaId }));
    });
  };

  const desasociar = (u: Usuario) =>
    confirmar("¿Quitar de la empresa?", `${u.nombre ?? u.usuario} deja de pertenecer a su empresa.`, "Quitar", () =>
      conOcupado(u.id, async () => {
        await desasociarUsuarioEmpresa(u.id);
        setEmpresaDe((m) => ({ ...m, [u.id]: null }));
        avisar("Listo", "El usuario ya no pertenece a la empresa.");
      })
    );

  const eliminar = (u: Usuario) =>
    confirmar("¿Eliminar este usuario?", `${u.nombre ?? ""} ${u.apellido ?? ""} (${u.usuario ?? u.email ?? u.id})`, "Eliminar", () =>
      conOcupado(u.id, async () => {
        await eliminarUsuario(u.id);
        setUsuarios((l) => l.filter((x) => x.id !== u.id));
        setAbierto(null);
      })
    );

  const opcionesPerfil = ASIGNABLES.map((id) => ({ value: id, label: PERFIL[id].nombre }));
  const opcionesEmpresa = useMemo(
    () =>
      [...empresas]
        .sort((a, b) => String(a.nombre ?? "").localeCompare(String(b.nombre ?? "")))
        .map((e) => ({ value: e.id, label: e.nombre ?? `Empresa #${e.id}` })),
    [empresas]
  );

  return (
    <View style={{ flex: 1, backgroundColor: background }}>
      <ScrollView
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
          <Text style={[styles.kicker, { color: headerText }]}>
            {cargando ? "Usuarios" : `${usuarios.length} ${usuarios.length === 1 ? "usuario" : "usuarios"}`}
          </Text>
          <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder="Buscar por nombre, usuario, email o DNI" onHeader />
        </HeaderBand>

        <View style={styles.filtros}>
          <ChipGroup<Filtro>
            value={filtro}
            onChange={(f) => {
              setFiltro(f);
              setAbierto(null);
            }}
            options={[
              { key: "todos", label: "Todos", count: usuarios.length },
              ...[2, 3, 4, 5, 1].map((id) => ({ key: String(id) as Filtro, label: PERFIL[id].nombre, count: cuenta[id] ?? 0 })),
            ]}
          />
        </View>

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
            <EmptyState icon="people-outline" title="Sin resultados" description="Probá con otro filtro o búsqueda." />
          ) : (
            visibles.map((u) => {
              const perfil = PERFIL[u.perfil_id] ?? { nombre: "Desconocido", variante: "default" as BadgeVariant };
              const expandido = abierto === u.id;
              const esYo = u.id === miId;
              const esAdmin = u.perfil_id === 1;
              const empresaId = empresaDe[u.id];
              const acciones: Accion[] = [];
              if (STAFF.includes(u.perfil_id) && empresaId) {
                acciones.push({ icon: "unlink-outline", label: "Quitar de la empresa", onPress: () => desasociar(u) });
              }
              if (!esYo && !esAdmin) acciones.push({ icon: "trash-outline", label: "Eliminar", onPress: () => eliminar(u), peligro: true });

              return (
                <Card key={u.id} padded={false} style={styles.card}>
                  <ListRow
                    icon="person"
                    iconColor={primary}
                    title={`${u.nombre ?? ""} ${u.apellido ?? ""}`.trim() || u.usuario || `Usuario #${u.id}`}
                    subtitle={[u.usuario && `@${u.usuario}`, u.email].filter(Boolean).join(" · ") || undefined}
                    right={
                      <Badge variant={perfil.variante} size="sm">
                        {perfil.nombre}
                      </Badge>
                    }
                    onPress={() => abrir(u)}
                    accessibilityLabel={`${u.nombre ?? u.usuario}, ${perfil.nombre}`}
                    last
                  />
                  {expandido && (
                    <>
                      <View style={[styles.detalle, { borderTopColor: borderSubtle }]}>
                        <Dato etiqueta="DNI" valor={u.dni} color={text} sub={textSecondary} />
                        <Dato etiqueta="Teléfono" valor={u.telefono} color={text} sub={textSecondary} />
                        <Dato etiqueta="ID" valor={u.id} color={text} sub={textSecondary} />

                        {!esAdmin && !esYo && (
                          <View style={{ marginTop: 8 }}>
                            <SelectField
                              label="Perfil"
                              icon="shield-checkmark-outline"
                              value={u.perfil_id}
                              options={opcionesPerfil}
                              onChange={(v) => cambiarPerfil(u, v)}
                              disabled={ocupado === u.id}
                            />
                            {STAFF.includes(u.perfil_id) && (
                              <SelectField
                                label="Empresa"
                                icon="business-outline"
                                value={empresaId ?? null}
                                options={opcionesEmpresa}
                                onChange={(v) => asociar(u, v)}
                                placeholder={u.id in empresaDe ? "Sin empresa" : "Cargando…"}
                                disabled={ocupado === u.id || !(u.id in empresaDe)}
                                searchable
                              />
                            )}
                          </View>
                        )}
                        {ocupado === u.id && <ActivityIndicator color={primary} />}
                        {!!errorFila[u.id] && <Text style={[styles.error, { color: errorColor }]}>{errorFila[u.id]}</Text>}
                      </View>
                      {acciones.length > 0 && <ActionBar acciones={acciones} />}
                    </>
                  )}
                </Card>
              );
            })
          )}
        </View>
      </ScrollView>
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
  filtros: { paddingHorizontal: 16, paddingTop: 14 },
  lista: { paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  card: { borderRadius: 16 },
  detalle: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, gap: 10 },
  dato: { flexDirection: "row", justifyContent: "space-between", gap: 16 },
  datoEtiqueta: { fontSize: 13, fontWeight: "600" },
  datoValor: { fontSize: 14, fontWeight: "600", flexShrink: 1, textAlign: "right" },
  error: { fontSize: 13, fontWeight: "600" },
  centro: { alignItems: "center", gap: 12, paddingBottom: 24 },
});
