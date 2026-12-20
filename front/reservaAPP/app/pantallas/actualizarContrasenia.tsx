import React, { useRef, useState } from "react";
import { Alert, Platform, TextInput } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { Button, FeedbackBanner, FormScreen, FormSection, InputField, PasswordChecklist } from "@/components/ui";
import { actualizarContraseña } from "@/services/usuarioService";
import { contraseniaValida } from "@/utils/contrasenia";

type Campo = "actual" | "nueva" | "repetir";
type Errores = Partial<Record<Campo, string>>;

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

export default function ActualizarContrasenia() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  return <ActualizarContraseniaContenido usuarioId={Number(userInfo.id)} />;
}

function ActualizarContraseniaContenido({ usuarioId }: { usuarioId: number }) {
  const router = useRouter();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetir, setRepetir] = useState("");
  const [errores, setErrores] = useState<Errores>({});
  const [errorApi, setErrorApi] = useState("");
  const [guardando, setGuardando] = useState(false);
  const refNueva = useRef<TextInput>(null);
  const refRepetir = useRef<TextInput>(null);

  const limpiar = (campo: Campo) => {
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const guardar = async () => {
    setErrorApi("");
    const e: Errores = {};
    if (!actual) e.actual = "Ingresá tu contraseña actual";
    if (!contraseniaValida(nueva)) e.nueva = "La nueva contraseña no cumple los requisitos";
    else if (nueva === actual) e.nueva = "Tiene que ser distinta de la actual";
    if (repetir !== nueva) e.repetir = "Las contraseñas no coinciden";
    setErrores(e);
    if (Object.keys(e).length) return;

    setGuardando(true);
    try {
      await actualizarContraseña(usuarioId, { contraseniaActual: actual, nuevaContrasenia: nueva });
      avisar("Contraseña actualizada", "La próxima vez que ingreses usá la nueva contraseña.");
      if (router.canGoBack()) router.back();
      else router.replace("/(tabs)/perfil");
    } catch (err: any) {
      const data = err?.response?.data;
      if (err?.response?.status === 401) {
        setErrores({ actual: data?.message || "La contraseña actual es incorrecta" });
      } else if (Array.isArray(data?.errors) && data.errors.length) {
        const nuevos: Errores = {};
        data.errors.forEach((x: any) => {
          if (x.path === "contraseniaActual") nuevos.actual = x.msg;
          else nuevos.nueva = x.msg;
        });
        setErrores(nuevos);
      } else {
        setErrorApi(data?.message || "No se pudo actualizar la contraseña. Intentá de nuevo.");
      }
    } finally {
      setGuardando(false);
    }
  };

  return (
    <FormScreen
      footer={
        <Button variant="primary" size="lg" fullWidth loading={guardando} onPress={guardar}>
          Cambiar contraseña
        </Button>
      }
    >
      {!!errorApi && <FeedbackBanner type="error" message={errorApi} onDismiss={() => setErrorApi("")} />}

      <FormSection titulo="Contraseña actual" descripcion="Por seguridad, confirmá primero la que usás hoy.">
        <InputField
          label="Contraseña actual"
          icon="lock-closed-outline"
          isPassword
          autoCapitalize="none"
          autoComplete="current-password"
          returnKeyType="next"
          onSubmitEditing={() => refNueva.current?.focus()}
          value={actual}
          onChangeText={(v) => {
            setActual(v);
            limpiar("actual");
          }}
          error={errores.actual}
          required
        />
      </FormSection>

      <FormSection titulo="Nueva contraseña">
        <InputField
          ref={refNueva}
          label="Nueva contraseña"
          icon="key-outline"
          isPassword
          autoCapitalize="none"
          autoComplete="new-password"
          returnKeyType="next"
          onSubmitEditing={() => refRepetir.current?.focus()}
          value={nueva}
          onChangeText={(v) => {
            setNueva(v);
            limpiar("nueva");
          }}
          error={errores.nueva}
          required
        />
        <PasswordChecklist valor={nueva} />
        <InputField
          ref={refRepetir}
          label="Repetí la nueva contraseña"
          icon="key-outline"
          isPassword
          autoCapitalize="none"
          returnKeyType="done"
          onSubmitEditing={guardar}
          value={repetir}
          onChangeText={(v) => {
            setRepetir(v);
            limpiar("repetir");
          }}
          error={errores.repetir}
          required
        />
      </FormSection>
    </FormScreen>
  );
}
