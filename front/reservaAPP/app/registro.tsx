import React, { useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet, Alert, Platform } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { registrarUsuario } from "../services/authService";
import { abrirEnlace, URL_PRIVACIDAD, URL_TERMINOS } from "../constants/legal";
import { useThemeColor } from "@/components/Themed";
import { AuthLayout, Button, InputField, PasswordChecklist } from "@/components/ui";
import { contraseniaValida } from "@/utils/contrasenia";

type Campo = "nombre" | "apellido" | "dni" | "telefono" | "email" | "usuario" | "contrasenia" | "aceptaTerminos";
type Errores = Partial<Record<Campo, string>>;

export default function RegistroScreen() {
  const router = useRouter();
  const primary = useThemeColor({}, "primary");
  const success = useThemeColor({}, "success");
  const text = useThemeColor({}, "text");
  const textSecondary = useThemeColor({}, "textSecondary");
  const textMuted = useThemeColor({}, "textMuted");
  const errorColor = useThemeColor({}, "error");
  const surfaceElevated = useThemeColor({}, "surfaceElevated");

  const [form, setForm] = useState({
    nombre: "",
    apellido: "",
    dni: "",
    telefono: "",
    email: "",
    usuario: "",
    contrasenia: "",
  });
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [errores, setErrores] = useState<Errores>({});
  const [cargando, setCargando] = useState(false);
  const refs = {
    apellido: useRef<any>(null),
    dni: useRef<any>(null),
    telefono: useRef<any>(null),
    email: useRef<any>(null),
    usuario: useRef<any>(null),
    contrasenia: useRef<any>(null),
  };

  const cambiar = (campo: keyof typeof form) => (valor: string) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const validar = (): Errores => {
    const e: Errores = {};
    if (!form.nombre.trim()) e.nombre = "Ingresá tu nombre";
    if (!form.apellido.trim()) e.apellido = "Ingresá tu apellido";
    const dni = form.dni.replace(/\D/g, "");
    if (!dni) e.dni = "Ingresá tu DNI";
    else if (dni.length < 7 || dni.length > 8) e.dni = "El DNI tiene 7 u 8 números";
    if (form.telefono.replace(/\D/g, "").length < 10) e.telefono = "Ingresá el teléfono con característica (10 números)";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = "Ingresá un email válido";
    if (form.usuario.trim().length < 3) e.usuario = "Mínimo 3 caracteres";
    if (!contraseniaValida(form.contrasenia)) e.contrasenia = "La contraseña no cumple los requisitos";
    if (!aceptaTerminos) e.aceptaTerminos = "Tenés que aceptar los términos y la política de privacidad";
    return e;
  };

  const handleRegistro = async () => {
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length > 0) return;

    const payload = {
      nombre: form.nombre.trim(),
      apellido: form.apellido.trim(),
      dni: parseInt(form.dni.replace(/\D/g, ""), 10),
      telefono: form.telefono.replace(/\D/g, ""),
      email: form.email.trim().toLowerCase(),
      usuario: form.usuario.trim().toLowerCase(),
      contrasenia: form.contrasenia,
      aceptaTerminos: true,
    };

    setCargando(true);
    try {
      await registrarUsuario(payload);
      const mensaje =
        "Te enviamos un correo con un enlace para verificar tu cuenta. Revisá tu bandeja de entrada (y también la de spam).";
      if (Platform.OS === "web") window.alert(`Verificá tu email\n${mensaje}`);
      else Alert.alert("Verificá tu email", mensaje);
      router.replace("/login");
    } catch (error: any) {
      const lista = Array.isArray(error?.errors) ? error.errors : Array.isArray(error?.errores) ? error.errores : null;
      if (lista) {
        const nuevos: Errores = {};
        lista.forEach((err: any) => {
          if (err?.path) nuevos[err.path as Campo] = err.msg;
        });
        setErrores(nuevos);
      } else {
        const msg = error?.message || error?.mensaje || "Ocurrió un error inesperado al registrarse";
        if (Platform.OS === "web") window.alert(msg);
        else Alert.alert("No pudimos crear la cuenta", msg);
      }
    } finally {
      setCargando(false);
    }
  };

  const mostrarRequisitos = form.contrasenia.length > 0 || !!errores.contrasenia;

  return (
    <AuthLayout titulo="Crear cuenta" subtitulo="Completá tus datos para empezar a viajar" onVolver={() => router.replace("/login")}>
      <View style={styles.fila}>
        <View style={{ flex: 1 }}>
          <InputField
            label="Nombre"
            value={form.nombre}
            onChangeText={cambiar("nombre")}
            error={errores.nombre}
            autoComplete="given-name"
            returnKeyType="next"
            onSubmitEditing={() => refs.apellido.current?.focus()}
            required
          />
        </View>
        <View style={{ flex: 1 }}>
          <InputField
            ref={refs.apellido}
            label="Apellido"
            value={form.apellido}
            onChangeText={cambiar("apellido")}
            error={errores.apellido}
            autoComplete="family-name"
            returnKeyType="next"
            onSubmitEditing={() => refs.dni.current?.focus()}
            required
          />
        </View>
      </View>

      <InputField
        ref={refs.dni}
        label="DNI"
        icon="card-outline"
        placeholder="Solo números"
        keyboardType="number-pad"
        value={form.dni}
        onChangeText={cambiar("dni")}
        error={errores.dni}
        maxLength={10}
        returnKeyType="next"
        onSubmitEditing={() => refs.telefono.current?.focus()}
        required
      />
      <InputField
        ref={refs.telefono}
        label="Teléfono"
        icon="call-outline"
        placeholder="Ej: 3794 123456"
        keyboardType="phone-pad"
        autoComplete="tel"
        value={form.telefono}
        onChangeText={cambiar("telefono")}
        error={errores.telefono}
        returnKeyType="next"
        onSubmitEditing={() => refs.email.current?.focus()}
        required
      />
      <InputField
        ref={refs.email}
        label="Email"
        icon="mail-outline"
        placeholder="tu@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        value={form.email}
        onChangeText={cambiar("email")}
        error={errores.email}
        helper="Te vamos a enviar un enlace para verificarlo"
        returnKeyType="next"
        onSubmitEditing={() => refs.usuario.current?.focus()}
        required
      />
      <InputField
        ref={refs.usuario}
        label="Usuario"
        icon="at-outline"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        value={form.usuario}
        onChangeText={cambiar("usuario")}
        error={errores.usuario}
        returnKeyType="next"
        onSubmitEditing={() => refs.contrasenia.current?.focus()}
        required
      />
      <InputField
        ref={refs.contrasenia}
        label="Contraseña"
        icon="lock-closed-outline"
        isPassword
        autoComplete="new-password"
        value={form.contrasenia}
        onChangeText={cambiar("contrasenia")}
        error={errores.contrasenia}
        maxLength={64}
        required
      />

      {mostrarRequisitos && <PasswordChecklist valor={form.contrasenia} />}

      <Pressable
        style={styles.terminos}
        onPress={() => {
          setAceptaTerminos((v) => !v);
          setErrores((e) => ({ ...e, aceptaTerminos: undefined }));
        }}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: aceptaTerminos }}
      >
        <Ionicons name={aceptaTerminos ? "checkbox" : "square-outline"} size={24} color={aceptaTerminos ? primary : textMuted} />
        <Text style={[styles.terminosTexto, { color: textSecondary }]}>
          Soy mayor de 18 años y acepto los{" "}
          <Text style={[styles.link, { color: primary }]} onPress={() => abrirEnlace(URL_TERMINOS)}>
            términos y condiciones
          </Text>{" "}
          y la{" "}
          <Text style={[styles.link, { color: primary }]} onPress={() => abrirEnlace(URL_PRIVACIDAD)}>
            política de privacidad
          </Text>
          .
        </Text>
      </Pressable>
      {!!errores.aceptaTerminos && <Text style={[styles.error, { color: errorColor }]}>{errores.aceptaTerminos}</Text>}

      <Button variant="primary" size="lg" fullWidth loading={cargando} onPress={handleRegistro} style={{ marginTop: 18 }}>
        Crear cuenta
      </Button>

      <Text style={[styles.pie, { color: textSecondary }]}>
        ¿Ya tenés cuenta?{" "}
        <Text style={[styles.link, { color: primary }]} onPress={() => router.replace("/login")}>
          Iniciar sesión
        </Text>
      </Text>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: "row", gap: 12 },
  terminos: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 4 },
  terminosTexto: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: "500" },
  link: { fontWeight: "800" },
  error: { fontSize: 13, fontWeight: "600", marginTop: 6 },
  pie: { textAlign: "center", fontSize: 14, fontWeight: "500", marginTop: 20 },
});
