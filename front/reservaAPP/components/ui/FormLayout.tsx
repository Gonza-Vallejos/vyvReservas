import React from "react";
import { View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, ViewStyle } from "react-native";
import { useThemeColor } from "../Themed";
import Card from "./Card";

/** Pantalla de formulario: contenido desplazable y acciones fijas abajo. */
export function FormScreen({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) {
  const background = useThemeColor({}, "background");
  const surface = useThemeColor({}, "surface");
  const border = useThemeColor({}, "borderSubtle");
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.contenido}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {footer && <View style={[styles.pie, { backgroundColor: surface, borderTopColor: border }]}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

/** Bloque de un formulario con título (y descripción opcional). */
export function FormSection({
  titulo,
  descripcion,
  children,
  style,
}: {
  titulo?: string;
  descripcion?: string;
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  return (
    <Card style={[styles.seccion, style] as any}>
      {!!titulo && <Text style={[styles.titulo, { color: text }]}>{titulo}</Text>}
      {!!descripcion && <Text style={[styles.descripcion, { color: textSecondary }]}>{descripcion}</Text>}
      <View style={{ marginTop: titulo || descripcion ? 12 : 0 }}>{children}</View>
    </Card>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: 16, gap: 14, paddingBottom: 32, width: "100%", maxWidth: 720, alignSelf: "center" },
  pie: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: Platform.OS === "ios" ? 28 : 14, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  seccion: { borderRadius: 18, paddingBottom: 4 },
  titulo: { fontSize: 16, fontWeight: "800" },
  descripcion: { fontSize: 13, fontWeight: "500", marginTop: 4, lineHeight: 18 },
});
