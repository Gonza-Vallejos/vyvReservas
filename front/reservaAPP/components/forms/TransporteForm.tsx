import React, { useEffect, useState } from "react";
import { View, StyleSheet, ActivityIndicator, Alert, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import { Button, FeedbackBanner, FormScreen, FormSection, InputField } from "@/components/ui";
import {
  crearTransporte,
  editarTransporte,
  obtenerTransporteId,
  verificarTransporteSinReservas,
} from "@/services/transporteService";

type Campo = "nombre" | "patente" | "marca" | "cantLugares";
type Errores = Partial<Record<Campo, string>>;

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

/** Formulario único para dar de alta y editar transportes. */
export default function TransporteForm({ transporteId }: { transporteId?: number }) {
  const editando = !!transporteId;
  const { userInfo } = useAuth();
  const router = useRouter();
  const primary = useThemeColor({}, "primary");

  const [form, setForm] = useState({ nombre: "", patente: "", marca: "", cantLugares: "" });
  const [errores, setErrores] = useState<Errores>({});
  const [errorApi, setErrorApi] = useState("");
  const [cargando, setCargando] = useState(editando);
  const [guardando, setGuardando] = useState(false);
  const [lugaresBloqueados, setLugaresBloqueados] = useState(false);

  useEffect(() => {
    if (!transporteId) return;
    (async () => {
      try {
        const t = await obtenerTransporteId(transporteId);
        setForm({
          nombre: t?.nombre ?? "",
          patente: t?.patente ?? "",
          marca: t?.marca ?? "",
          cantLugares: t?.cantLugares != null ? String(t.cantLugares) : "",
        });
        const estado = await verificarTransporteSinReservas(transporteId).catch(() => null);
        setLugaresBloqueados(estado ? !estado.sinReservas : false);
      } catch {
        setErrorApi("No pudimos cargar el transporte.");
      } finally {
        setCargando(false);
      }
    })();
  }, [transporteId]);

  const cambiar = (campo: Campo) => (valor: string) => {
    const limpio =
      campo === "patente"
        ? valor.toUpperCase().replace(/[^A-Z0-9]/g, "")
        : campo === "cantLugares"
          ? valor.replace(/\D/g, "")
          : valor;
    setForm((f) => ({ ...f, [campo]: limpio }));
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const validar = (): Errores => {
    const e: Errores = {};
    if (!form.nombre.trim()) e.nombre = "Ingresá un nombre para identificar la unidad";
    if (!editando) {
      if (!/^[A-Z]{2}\d{3}[A-Z]{2}$/.test(form.patente)) e.patente = "Formato AB123CD (2 letras, 3 números, 2 letras)";
      if (!form.marca.trim()) e.marca = "Ingresá la marca";
    }
    const n = Number(form.cantLugares);
    if (!form.cantLugares || !Number.isInteger(n) || n < 10) e.cantLugares = "Tiene que tener al menos 10 lugares";
    return e;
  };

  const guardar = async () => {
    setErrorApi("");
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length > 0) return;

    setGuardando(true);
    try {
      if (editando) {
        await editarTransporte(transporteId!, {
          nombre: form.nombre.trim(),
          cantLugares: Number(form.cantLugares),
          empresa_id: userInfo?.empresa_id,
        });
      } else {
        await crearTransporte({
          nombre: form.nombre.trim(),
          patente: form.patente,
          marca: form.marca.trim(),
          cantLugares: Number(form.cantLugares),
          empresa_id: userInfo?.empresa_id,
        });
      }
      avisar(editando ? "Transporte actualizado" : "Transporte creado");
      router.back();
    } catch (err: any) {
      const lista = err?.response?.data?.errors;
      if (Array.isArray(lista) && lista.length) {
        const nuevos: Errores = {};
        const sueltos: string[] = [];
        lista.forEach((x: any) => {
          if (["nombre", "patente", "marca", "cantLugares"].includes(x.path)) nuevos[x.path as Campo] = x.msg;
          else sueltos.push(x.msg);
        });
        setErrores(nuevos);
        if (sueltos.length) setErrorApi(sueltos.join("\n"));
      } else {
        setErrorApi(err?.response?.data?.message || "No se pudo guardar el transporte. Intentá de nuevo.");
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
          {editando ? "Guardar cambios" : "Crear transporte"}
        </Button>
      }
    >
      {!!errorApi && <FeedbackBanner type="error" message={errorApi} onDismiss={() => setErrorApi("")} />}

      <FormSection titulo="Datos de la unidad" descripcion={editando ? "La patente y la marca no se pueden cambiar." : undefined}>
        <InputField
          label="Nombre"
          icon="bus-outline"
          placeholder="Ej: Trafic 1"
          value={form.nombre}
          onChangeText={cambiar("nombre")}
          error={errores.nombre}
          required
        />
        <InputField
          label="Patente"
          icon="card-outline"
          placeholder="AB123CD"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          value={form.patente}
          onChangeText={cambiar("patente")}
          error={errores.patente}
          editable={!editando}
          required={!editando}
        />
        <InputField
          label="Marca"
          icon="pricetag-outline"
          placeholder="Ej: Renault"
          value={form.marca}
          onChangeText={cambiar("marca")}
          error={errores.marca}
          editable={!editando}
          required={!editando}
        />
        <InputField
          label="Cantidad de lugares"
          icon="people-outline"
          placeholder="Mínimo 10"
          keyboardType="number-pad"
          maxLength={3}
          value={form.cantLugares}
          onChangeText={cambiar("cantLugares")}
          error={errores.cantLugares}
          editable={!lugaresBloqueados}
          helper={lugaresBloqueados ? "No se puede cambiar: la unidad ya tiene viajes con reservas." : undefined}
          required
        />
      </FormSection>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
});
