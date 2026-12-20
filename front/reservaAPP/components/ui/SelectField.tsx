import React, { useMemo, useState } from "react";
import { View, Text, Pressable, StyleSheet, Modal, FlatList, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeColor } from "../Themed";
import FieldShell from "./FieldShell";
import SearchBar from "./SearchBar";

export interface Opcion<V extends string | number> {
  value: V;
  label: string;
  sublabel?: string;
}

interface SelectFieldProps<V extends string | number> {
  label: string;
  value: V | null | undefined;
  options: Opcion<V>[];
  onChange: (value: V, opcion: Opcion<V>) => void;
  placeholder?: string;
  icon?: React.ComponentProps<typeof FieldShell>["icon"];
  error?: string;
  helper?: React.ReactNode;
  required?: boolean;
  disabled?: boolean;
  /** Con buscador (por defecto si hay más de 7 opciones). */
  searchable?: boolean;
  vacio?: string;
}

/** Selector con lista en una hoja inferior (y buscador si hay muchas opciones). */
export default function SelectField<V extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder = "Elegir",
  icon,
  error,
  helper,
  required,
  disabled,
  searchable,
  vacio = "No hay opciones disponibles",
}: SelectFieldProps<V>) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const insets = useSafeAreaInsets();
  const surface = useThemeColor({}, "surface");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const primary = useThemeColor({}, "primary");
  const border = useThemeColor({}, "borderSubtle");
  const overlay = useThemeColor({}, "overlay");

  const seleccionada = options.find((o) => o.value === value);
  const conBuscador = searchable ?? options.length > 7;

  const visibles = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    if (!t) return options;
    return options.filter((o) => `${o.label} ${o.sublabel ?? ""}`.toLowerCase().includes(t));
  }, [options, busqueda]);

  const cerrar = () => {
    setAbierto(false);
    setBusqueda("");
  };

  return (
    <>
      <FieldShell
        label={label}
        icon={icon}
        valor={seleccionada ? seleccionada.label : undefined}
        placeholder={placeholder}
        error={error}
        helper={helper}
        required={required}
        disabled={disabled}
        onPress={() => setAbierto(true)}
      />
      <Modal visible={abierto} transparent animationType="slide" onRequestClose={cerrar}>
        <Pressable style={[styles.fondo, { backgroundColor: overlay }]} onPress={cerrar} accessibilityLabel="Cerrar" />
        <View style={[styles.hoja, { backgroundColor: surface, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.asa} />
          <View style={styles.cabecera}>
            <Text style={[styles.titulo, { color: text }]}>{label}</Text>
            <Pressable onPress={cerrar} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cerrar">
              <Ionicons name="close" size={24} color={textSecondary} />
            </Pressable>
          </View>
          {conBuscador && (
            <SearchBar value={busqueda} onChangeText={setBusqueda} placeholder="Buscar" style={{ marginHorizontal: 16, marginBottom: 8 }} />
          )}
          <FlatList
            data={visibles}
            keyExtractor={(o) => String(o.value)}
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: Platform.OS === "web" ? 420 : undefined }}
            ListEmptyComponent={<Text style={[styles.vacio, { color: textMuted }]}>{busqueda ? "Sin resultados" : vacio}</Text>}
            renderItem={({ item }) => {
              const activa = item.value === value;
              return (
                <Pressable
                  onPress={() => {
                    onChange(item.value, item);
                    cerrar();
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activa }}
                  style={({ pressed }) => [styles.opcion, { borderBottomColor: border }, pressed && { opacity: 0.6 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.opcionTexto, { color: activa ? primary : text }]}>{item.label}</Text>
                    {!!item.sublabel && <Text style={[styles.opcionSub, { color: textMuted }]}>{item.sublabel}</Text>}
                  </View>
                  {activa && <Ionicons name="checkmark-circle" size={22} color={primary} />}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1 },
  hoja: {
    maxHeight: "75%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
  },
  asa: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#CBD5E1", marginBottom: 8 },
  cabecera: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 8 },
  titulo: { fontSize: 18, fontWeight: "800" },
  opcion: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 15, borderBottomWidth: StyleSheet.hairlineWidth, gap: 10 },
  opcionTexto: { fontSize: 16, fontWeight: "600" },
  opcionSub: { fontSize: 13, fontWeight: "500", marginTop: 2 },
  vacio: { textAlign: "center", padding: 24, fontSize: 14 },
});
