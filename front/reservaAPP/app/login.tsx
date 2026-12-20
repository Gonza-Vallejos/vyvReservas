import React, { useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
  Image,
} from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "../context/AuthContext";
import { loginUsuario, reenviarVerificacion } from "../services/authService";
import { useTheme } from "@/components/Themed";
import {
  Button,
  InputField,
  FeedbackBanner,
  Card,
  Title,
  Subtitle,
  Body,
  Caption,
  FadeInView,
  AuthLayout,
} from "@/components/ui";
import { Spacing, Radii } from "@/constants/Spacing";

export default function LoginScreen({
  onLoginSuccess,
}: {
  onLoginSuccess?: () => void;
}) {
  const { login } = useAuth();
  const { colors, isDark } = useTheme();
  const router = useRouter();

  const [usuario, setUsuario] = useState("");
  const [contrasenia, setPassword] = useState("");
  const [errorMensaje, setErrorMensaje] = useState("");
  const [loading, setLoading] = useState(false);
  // Cuenta sin verificar: se ofrece reenviar el email de verificación.
  const [sinVerificar, setSinVerificar] = useState(false);
  const [emailReenvio, setEmailReenvio] = useState("");
  const [reenviando, setReenviando] = useState(false);
  const [avisoReenvio, setAvisoReenvio] = useState("");

  const passwordInputRef = useRef<any>(null);

  const handleLogin = async () => {
    if (!usuario.trim() || !contrasenia.trim()) {
      setErrorMensaje("Por favor ingresa tu usuario y contraseña");
      return;
    }

    setLoading(true);
    setErrorMensaje("");
    setSinVerificar(false);
    try {
      const limpioUsuario = usuario.trim();
      const limpiaContrasenia = contrasenia.trim();
      const res = await loginUsuario(limpioUsuario, limpiaContrasenia);
      const token = res?.data?.token || res?.token;

      if (!token) {
        throw new Error("No se recibió token del servidor");
      }

      await login(token);
      await AsyncStorage.setItem("token", token);

      if (onLoginSuccess) {
        onLoginSuccess();
      }

      router.replace("/(tabs)");
    } catch (error: any) {
      console.error(
        "Error al iniciar sesión:",
        error.response?.data || error.message
      );
      if (error.response?.data?.code === "EMAIL_NOT_VERIFIED") {
        setSinVerificar(true);
        if (usuario.includes("@")) setEmailReenvio(usuario.trim());
      }
      const mensaje =
        error.response?.data?.message ||
        (error.message?.includes("Network")
          ? "Error de conexión con el servidor. Verifica tu internet."
          : "Usuario o contraseña incorrectos");
      setErrorMensaje(mensaje);
    } finally {
      setLoading(false);
    }
  };

  const handleReenviar = async () => {
    if (!/^\S+@\S+\.\S+$/.test(emailReenvio.trim())) {
      setErrorMensaje("Ingresá un email válido");
      return;
    }
    setReenviando(true);
    try {
      const res = await reenviarVerificacion(emailReenvio.trim());
      setAvisoReenvio(res?.message || "Si la cuenta existe, te enviamos un nuevo enlace.");
      setSinVerificar(false);
    } catch (error: any) {
      setErrorMensaje(error.response?.data?.message || "No pudimos reenviar el email. Probá más tarde.");
    } finally {
      setReenviando(false);
    }
  };

  const handleUsuarioChange = (text: string) => {
    setUsuario(text);
    if (errorMensaje) setErrorMensaje("");
  };

  const handlePasswordChange = (text: string) => {
    setPassword(text);
    if (errorMensaje) setErrorMensaje("");
  };

  return (
    <AuthLayout titulo="Iniciar sesión" subtitulo="Ingresá con tu usuario o email">
      {errorMensaje ? (
        <FeedbackBanner
          type="error"
          message={errorMensaje}
          onDismiss={() => setErrorMensaje("")}
          style={{ marginBottom: Spacing.md }}
        />
      ) : null}

      {avisoReenvio ? (
        <FeedbackBanner
          type="success"
          message={avisoReenvio}
          onDismiss={() => setAvisoReenvio("")}
          style={{ marginBottom: Spacing.md }}
        />
      ) : null}

      {sinVerificar ? (
        <View style={{ marginBottom: Spacing.md }}>
          <InputField
            label="Email de la cuenta"
            icon="mail-outline"
            placeholder="tu@email.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            value={emailReenvio}
            onChangeText={setEmailReenvio}
          />
          <Button variant="secondary" fullWidth loading={reenviando} onPress={handleReenviar}>
            Reenviar email de verificación
          </Button>
        </View>
      ) : null}

      <InputField
        label="Usuario o email"
        icon="person-outline"
        placeholder="ej: usuario@ejemplo.com"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        value={usuario}
        onChangeText={handleUsuarioChange}
        returnKeyType="next"
        onSubmitEditing={() => passwordInputRef.current?.focus()}
        required
      />

      <InputField
        ref={passwordInputRef}
        label="Contraseña"
        icon="lock-closed-outline"
        placeholder="••••••••"
        isPassword
        autoComplete="password"
        value={contrasenia}
        onChangeText={handlePasswordChange}
        onSubmitEditing={handleLogin}
        returnKeyType="done"
        required
      />

      <Pressable
        onPress={() => router.push("/recuperarContrasenia")}
        hitSlop={8}
        style={styles.olvide}
        accessibilityRole="link"
      >
        <Text style={[styles.link, { color: colors.primary }]}>¿Olvidaste tu contraseña?</Text>
      </Pressable>

      <Button variant="primary" size="lg" fullWidth loading={loading} onPress={handleLogin}>
        Ingresar
      </Button>

      <View style={styles.separador}>
        <View style={[styles.linea, { backgroundColor: colors.border }]} />
        <Text style={[styles.separadorTexto, { color: colors.textMuted }]}>¿Primera vez?</Text>
        <View style={[styles.linea, { backgroundColor: colors.border }]} />
      </View>

      <Button variant="secondary" size="lg" fullWidth onPress={() => router.push("/registro")}>
        Crear una cuenta
      </Button>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  olvide: { alignSelf: "flex-end", marginTop: -4, marginBottom: 18, paddingVertical: 4 },
  link: { fontSize: 14, fontWeight: "700" },
  separador: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 20 },
  linea: { flex: 1, height: StyleSheet.hairlineWidth },
  separadorTexto: { fontSize: 13, fontWeight: "600" },
  container: {
    flex: 1,
  },
  scrollWrapper: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing["2xl"],
  },
  mobileHeader: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  iconBadge: {
    width: 68,
    height: 68,
    borderRadius: Radii.xl,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  mobileLogo: {
    width: 36,
    height: 36,
  },
  mobileTitle: {
    fontSize: 26,
    fontWeight: "800",
    marginBottom: Spacing.xs,
  },
  cardContainer: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    padding: Spacing.xl,
    borderRadius: Radii.xl,
  },
  cardTitle: {
    marginBottom: Spacing.xs,
  },
  cardSubtitle: {
    marginBottom: Spacing.lg,
  },
  submitButton: {
    marginTop: Spacing.sm,
  },
  linksContainer: {
    marginTop: Spacing.lg,
    alignItems: "center",
  },
  signupText: {
    marginBottom: Spacing.sm,
  },
  linkHighlight: {
    fontWeight: "700",
  },
  forgotPasswordButton: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  // Adaptabilidad Web
  webWrapper: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    maxWidth: 960,
    alignSelf: "center",
    width: "100%",
    paddingHorizontal: Spacing.xl,
  },
  webBrandSide: {
    flex: 1,
    paddingRight: Spacing["3xl"],
    alignItems: "flex-start",
  },
  webLogo: {
    width: 56,
    height: 56,
    marginBottom: Spacing.md,
  },
  webBrandTitle: {
    fontSize: 34,
    fontWeight: "900",
    marginBottom: Spacing.sm,
  },
  webBrandSlogan: {
    fontSize: 17,
    lineHeight: 24,
  },
  webFormSide: {
    flex: 1,
    maxWidth: 400,
    width: "100%",
  },
});
