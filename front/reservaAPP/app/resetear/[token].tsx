import React, { useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { resetearContrasenia } from "../../services/authService";
import { useThemeColor } from "@/components/Themed";
import { AuthLayout, Button, FeedbackBanner, InputField, PasswordChecklist } from "@/components/ui";
import { contraseniaValida } from "@/utils/contrasenia";

export default function ResetearContraseniaScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const success = useThemeColor({}, "success");
  const textSecondary = useThemeColor({}, "textSecondary");

  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleReset = async () => {
    setError("");
    if (!contraseniaValida(nueva)) {
      setError("La contraseña no cumple los requisitos.");
      return;
    }
    if (nueva !== repetida) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setLoading(true);
    try {
      await resetearContrasenia(String(token), nueva);
      setListo(true);
    } catch (err: any) {
      setError(
        err?.response?.data?.errors?.[0]?.msg ||
          err?.response?.data?.message ||
          "No pudimos actualizar la contraseña. El enlace puede haber vencido: pedí uno nuevo."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout titulo="Nueva contraseña" subtitulo="Elegí una contraseña segura para tu cuenta" onVolver={() => router.replace("/login")}>
      {listo ? (
        <View style={styles.listo}>
          <View style={[styles.icono, { backgroundColor: `${success}1A` }]}>
            <Ionicons name="checkmark-circle" size={40} color={success} />
          </View>
          <Text style={[styles.listoTexto, { color: textSecondary }]}>
            Tu contraseña fue actualizada. Ya podés ingresar con la nueva.
          </Text>
          <Button variant="primary" size="lg" fullWidth onPress={() => router.replace("/login")}>
            Iniciar sesión
          </Button>
        </View>
      ) : (
        <>
          {!!error && <FeedbackBanner type="error" message={error} onDismiss={() => setError("")} style={{ marginBottom: 12 }} />}
          <InputField
            label="Nueva contraseña"
            icon="lock-closed-outline"
            isPassword
            autoComplete="new-password"
            value={nueva}
            onChangeText={setNueva}
            maxLength={64}
            required
          />
          {nueva.length > 0 && <PasswordChecklist valor={nueva} />}
          <InputField
            label="Repetí la contraseña"
            icon="lock-closed-outline"
            isPassword
            autoComplete="new-password"
            value={repetida}
            onChangeText={setRepetida}
            onSubmitEditing={handleReset}
            maxLength={64}
            error={repetida && nueva !== repetida ? "No coincide con la anterior" : undefined}
            required
          />
          <Button variant="primary" size="lg" fullWidth loading={loading} onPress={handleReset} style={{ marginTop: 8 }}>
            Guardar contraseña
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
