import React, { useEffect, useState } from "react";
import { View, StyleSheet, ActivityIndicator, Alert, Platform } from "react-native";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { Button, FeedbackBanner, FormScreen, FormSection, InputField } from "@/components/ui";
import { obtenerPasajeroPorId, actualizarReserva } from "@/services/reservaService";

type Campo = "nombre" | "apellido" | "dni" | "ubicacionOrigen" | "ubicacionDestino";
type Errores = Partial<Record<Campo, string>>;
const CAMPOS: Campo[] = ["nombre", "apellido", "dni", "ubicacionOrigen", "ubicacionDestino"];

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

export default function ModificarPasajero() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (!userInfo) return <Redirect href="/login" />;
  if (userInfo.perfil !== "usuarioCliente") return <Redirect href="/(tabs)" />;
  return <ModificarPasajeroContenido />;
}

function ModificarPasajeroContenido() {
  const { id, idReserva, idViaje } = useLocalSearchParams<{ id: string; idReserva?: string; idViaje?: string }>();
  const router = useRouter();
  const primary = useThemeColor({}, "primary");

  const [form, setForm] = useState<Record<Campo, string>>({
    nombre: "",
    apellido: "",
    dni: "",
    ubicacionOrigen: "",
    ubicacionDestino: "",
  });
  const [reservaId, setReservaId] = useState<number | null>(null);
  const [errores, setErrores] = useState<Errores>({});
  const [errorApi, setErrorApi] = useState("");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const p = await obtenerPasajeroPorId(Number(id));
        setForm({
          nombre: p?.nombre ?? "",
          apellido: p?.apellido ?? "",
          dni: p?.dni != null ? String(p.dni) : "",
          ubicacionOrigen: p?.ubicacionOrigen ?? p?.reserva?.ubicacionOrigen ?? "",
          ubicacionDestino: p?.ubicacionDestino ?? p?.reserva?.ubicacionDestino ?? "",
        });
        setReservaId(p?.reserva_id ?? p?.reserva?.id ?? null);
      } catch {
        setErrorApi("No pudimos cargar los datos del pasajero.");
      } finally {
        setCargando(false);
      }
    })();
  }, [id]);

  const cambiar = (campo: Campo) => (valor: string) => {
    setForm((f) => ({ ...f, [campo]: campo === "dni" ? valor.replace(/\D/g, "") : valor }));
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const validar = (): Errores => {
    const e: Errores = {};
    if (!form.nombre.trim()) e.nombre = "Ingresá el nombre";
    if (!form.apellido.trim()) e.apellido = "Ingresá el apellido";
    if (!/^\d{4,8}$/.test(form.dni)) e.dni = "El DNI tiene entre 4 y 8 números";
    if (!form.ubicacionOrigen.trim()) e.ubicacionOrigen = "Indicá dónde sube";
    if (!form.ubicacionDestino.trim()) e.ubicacionDestino = "Indicá dónde baja";
    return e;
  };

  const guardar = async () => {
    setErrorApi("");
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length) return;

    setGuardando(true);
    try {
      await actualizarReserva(Number(id), { ...form, reserva_id: reservaId });
      avisar("Pasajero actualizado");
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: "/pantallas/detalleReserva", params: { idReserva, id: idViaje } });
    } catch (err: any) {
      const lista = err?.response?.data?.errors;
      if (Array.isArray(lista) && lista.length) {
        const nuevos: Errores = {};
        const sueltos: string[] = [];
        lista.forEach((x: any) => {
          const campo = String(x.path ?? "").split(".").pop() as Campo;
          if (CAMPOS.includes(campo)) nuevos[campo] = x.msg;
          else sueltos.push(x.msg);
        });
        setErrores(nuevos);
        if (sueltos.length) setErrorApi(sueltos.join("\n"));
      } else {
        setErrorApi(err?.response?.data?.message || "No se pudo actualizar el pasajero.");
      }
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) {
    return (
      <View style={styles.centro}>
        <ActivityIndicator size="large" color={primary} />
      </View>
    );
  }

  return (
    <FormScreen
      footer={
        <Button variant="primary" size="lg" fullWidth loading={guardando} onPress={guardar}>
          Guardar cambios
        </Button>
      }
    >
      {!!errorApi && <FeedbackBanner type="error" message={errorApi} onDismiss={() => setErrorApi("")} />}

      <FormSection titulo="Datos del pasajero">
        <InputField label="Nombre" icon="person-outline" value={form.nombre} onChangeText={cambiar("nombre")} error={errores.nombre} required />
        <InputField label="Apellido" icon="person-outline" value={form.apellido} onChangeText={cambiar("apellido")} error={errores.apellido} required />
        <InputField
          label="DNI"
          icon="card-outline"
          keyboardType="number-pad"
          maxLength={8}
          value={form.dni}
          onChangeText={cambiar("dni")}
          error={errores.dni}
          required
        />
      </FormSection>

      <FormSection titulo="Dónde sube y dónde baja" descripcion="Así el chofer sabe dónde buscarlo y dejarlo.">
        <InputField
          label="Lugar de subida"
          icon="location-outline"
          placeholder="Ej: Jujuy 345"
          value={form.ubicacionOrigen}
          onChangeText={cambiar("ubicacionOrigen")}
          error={errores.ubicacionOrigen}
          required
        />
        <InputField
          label="Lugar de bajada"
          icon="flag-outline"
          placeholder="Ej: Salta 345"
          value={form.ubicacionDestino}
          onChangeText={cambiar("ubicacionDestino")}
          error={errores.ubicacionDestino}
          required
        />
      </FormSection>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
});
