import React from "react";
import { View, Text, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Image, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeColor } from "../Themed";

interface AuthLayoutProps {
  titulo: string;
  subtitulo?: string;
  children: React.ReactNode;
  /** Muestra una flecha para volver (registro, recuperar contraseña). */
  onVolver?: () => void;
}

/**
 * Pantallas de acceso: franja del color de la marca con el logo y una hoja
 * blanca redondeada que sube con el formulario.
 */
export default function AuthLayout({ titulo, subtitulo, children, onVolver }: AuthLayoutProps) {
  const header = useThemeColor({}, "header");
  const headerText = useThemeColor({}, "headerText");
  const surface = useThemeColor({}, "surface");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: header }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.hero}>
          {onVolver && (
            <Pressable
              onPress={onVolver}
              hitSlop={10}
              style={styles.volver}
              accessibilityRole="button"
              accessibilityLabel="Volver"
            >
              <Ionicons name="arrow-back" size={24} color={headerText} />
            </Pressable>
          )}
          <View style={styles.logo}>
            <Image
              source={require("../../assets/images/bus-icon.png")}
              style={{ width: 34, height: 34, tintColor: header }}
              resizeMode="contain"
            />
          </View>
          <Text style={[styles.marca, { color: headerText }]}>V&V Reservas</Text>
          <Text style={[styles.slogan, { color: headerText }]}>Viajes y traslados seguros</Text>
        </View>

        <View style={[styles.hoja, { backgroundColor: surface }]}>
          <View style={styles.contenido}>
            <Text style={[styles.titulo, { color: text }]} accessibilityRole="header">
              {titulo}
            </Text>
            {!!subtitulo && <Text style={[styles.subtitulo, { color: textSecondary }]}>{subtitulo}</Text>}
            {children}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", paddingTop: 28, paddingBottom: 36, paddingHorizontal: 24 },
  volver: { position: "absolute", left: 16, top: 16, padding: 4 },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  marca: { fontSize: 24, fontWeight: "900", letterSpacing: 0.3 },
  slogan: { fontSize: 14, fontWeight: "500", opacity: 0.85, marginTop: 2 },
  hoja: { flex: 1, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  contenido: { width: "100%", maxWidth: 460, alignSelf: "center", paddingHorizontal: 22, paddingTop: 28, paddingBottom: 40 },
  titulo: { fontSize: 24, fontWeight: "900", marginBottom: 4 },
  subtitulo: { fontSize: 14, fontWeight: "500", marginBottom: 20 },
});
