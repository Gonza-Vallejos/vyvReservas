import React, { useState } from "react";
import { View, Text, StyleSheet, Platform } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { enviarEmailRecuperacion } from "../services/authService";
import { useThemeColor } from "@/components/Themed";
import { AuthLayout, Button, FeedbackBanner, InputField } from "@/components/ui";

const esEmailValido = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export default function RecuperarContrasenia() {
  const router = useRouter();
  const success = useThemeColor({}, "success");
  const textSecondary = useThemeColor({}, "textSecondary");

  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleRecuperar = async () => {
    setError("");
    if (!esEmailValido(email)) {
      setError("Ingresá un correo electrónico válido.");
      return;
    }
    setLoading(true);
    try {
      await enviarEmailRecuperacion(email.trim(), Platform.OS === "web" ? "web" : "movil");
      setEnviado(true);
    } catch {
      setError("No pudimos enviar el correo. Revisá tu conexión e intentá de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      titulo="Recuperar contraseña"
      subtitulo="Te enviamos un enlace a tu email para crear una nueva"
      onVolver={() => router.replace("/login")}
    >
      {enviado ? (
        <View style={styles.listo}>
          <View style={[styles.icono, { backgroundColor: `${success}1A` }]}>
            <Ionicons name="mail-open-outline" size={34} color={success} />
          </View>
          <Text style={[styles.listoTexto, { color: textSecondary }]}>
            Si <Text style={{ fontWeight: "800" }}>{email.trim()}</Text> está registrado, en unos minutos te llega un enlace
            para restablecer la contraseña. Revisá también la carpeta de spam.
          </Text>
          <Button variant="primary" size="lg" fullWidth onPress={() => router.replace("/login")}>
            Volver a iniciar sesión
          </Button>
          <Button variant="ghost" size="md" fullWidth onPress={() => setEnviado(false)}>
            Usar otro email
          </Button>
        </View>
      ) : (
        <>
          {!!error && (
            <FeedbackBanner type="error" message={error} onDismiss={() => setError("")} style={{ marginBottom: 12 }} />
          )}
          <InputField
            label="Email"
            icon="mail-outline"
            placeholder="tu@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              if (error) setError("");
            }}
            onSubmitEditing={handleRecuperar}
            returnKeyType="send"
            required
          />
          <Button variant="primary" size="lg" fullWidth loading={loading} onPress={handleRecuperar} style={{ marginTop: 8 }}>
            Enviar enlace
          </Button>
        </>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  listo: { alignItems: "center", gap: 12 },
  icono: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  listoTexto: { fontSize: 15, lineHeight: 22, textAlign: "center", fontWeight: "500", marginBottom: 8 },
});
