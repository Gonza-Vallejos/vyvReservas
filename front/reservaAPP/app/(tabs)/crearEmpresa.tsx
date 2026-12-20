import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Platform, TextInput } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { Button, FeedbackBanner, FormScreen, FormSection, InputField, SelectField } from "@/components/ui";
import type { Opcion } from "@/components/ui";
import { crearEmpresa } from "@/services/empresaService";
import { obtenerLocalidades } from "@/services/viajeServices";

type Campo = "nombre" | "direccion" | "cuit" | "telefono" | "email" | "localidad_id";
type Errores = Partial<Record<Campo, string>>;
const CAMPOS: Campo[] = ["nombre", "direccion", "cuit", "telefono", "email", "localidad_id"];
const VACIO = { nombre: "", direccion: "", cuit: "", telefono: "", email: "" };

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

export default function CrearEmpresa() {
  const { userInfo, isLoading } = useAuth();
  if (isLoading) return null;
  if (userInfo?.perfil !== "usuarioAdministrador") return <Redirect href="/(tabs)" />;
  return <CrearEmpresaContenido />;
}

function CrearEmpresaContenido() {
  const router = useRouter();
  const [form, setForm] = useState(VACIO);
  const [localidadId, setLocalidadId] = useState<number | null>(null);
  const [localidades, setLocalidades] = useState<{ id: number; nombre: string }[]>([]);
  const [errores, setErrores] = useState<Errores>({});
  const [errorApi, setErrorApi] = useState("");
  const [guardando, setGuardando] = useState(false);
  const refs = {
    direccion: useRef<TextInput>(null),
    cuit: useRef<TextInput>(null),
    telefono: useRef<TextInput>(null),
    email: useRef<TextInput>(null),
  };

  useEffect(() => {
    obtenerLocalidades()
      .then((data) => setLocalidades(Array.isArray(data) ? data : []))
      .catch(() => setErrorApi("No pudimos cargar las localidades."));
  }, []);

  const opciones: Opcion<number>[] = useMemo(
    () =>
      [...localidades]
        .sort((a, b) => a.nombre.localeCompare(b.nombre))
        .map((l) => ({ value: l.id, label: l.nombre })),
    [localidades]
  );

  const limpiar = (campo: Campo) => {
    if (errores[campo]) setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  const cambiar = (campo: keyof typeof VACIO) => (valor: string) => {
    const limpio = campo === "cuit" || campo === "telefono" ? valor.replace(/\D/g, "") : valor;
    setForm((f) => ({ ...f, [campo]: limpio }));
    limpiar(campo);
  };

  const validar = (): Errores => {
    const e: Errores = {};
    if (!form.nombre.trim()) e.nombre = "Ingresá el nombre de la empresa";
    if (!form.direccion.trim()) e.direccion = "Ingresá la dirección";
    if (!/^\d{1,11}$/.test(form.cuit)) e.cuit = "El CUIT tiene hasta 11 números, sin guiones";
    if (!/^\d{10,13}$/.test(form.telefono)) e.telefono = "Entre 10 y 13 números, con característica";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = "Ingresá un email válido";
    if (!localidadId) e.localidad_id = "Elegí la localidad";
    return e;
  };

  const guardar = async () => {
    setErrorApi("");
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length) return;

    setGuardando(true);
    try {
      await crearEmpresa({
        nombre: form.nombre.trim(),
        direccion: form.direccion.trim(),
        cuit: form.cuit,
        telefono: form.telefono,
        email: form.email.trim(),
        localidad_id: localidadId,
      });
      avisar("Empresa creada", `${form.nombre.trim()} ya está dada de alta.`);
      setForm(VACIO);
      setLocalidadId(null);
      setErrores({});
      router.navigate("/(tabs)/listarEmpresas");
    } catch (err: any) {
      const lista = err?.response?.data?.errors;
      if (Array.isArray(lista) && lista.length) {
        const nuevos: Errores = {};
        const sueltos: string[] = [];
        lista.forEach((x: any) => {
          if (CAMPOS.includes(x.path)) nuevos[x.path as Campo] = x.msg;
          else sueltos.push(x.msg);
        });
        setErrores(nuevos);
        if (sueltos.length) setErrorApi(sueltos.join("\n"));
      } else {
        setErrorApi(err?.response?.data?.message || "No se pudo crear la empresa. Intentá de nuevo.");
      }
    } finally {
      setGuardando(false);
    }
  };

  return (
    <FormScreen
      footer={
        <Button variant="primary" size="lg" fullWidth loading={guardando} onPress={guardar}>
          Crear empresa
        </Button>
      }
    >
      {!!errorApi && <FeedbackBanner type="error" message={errorApi} onDismiss={() => setErrorApi("")} />}

      <FormSection titulo="Datos de la empresa">
        <InputField
          label="Nombre"
          icon="business-outline"
          placeholder="Ej: Transportes del Valle"
          returnKeyType="next"
          onSubmitEditing={() => refs.cuit.current?.focus()}
          value={form.nombre}
          onChangeText={cambiar("nombre")}
          error={errores.nombre}
          required
        />
        <InputField
          ref={refs.cuit}
          label="CUIT"
          icon="document-text-outline"
          placeholder="Sin guiones"
          keyboardType="number-pad"
          maxLength={11}
          returnKeyType="next"
          onSubmitEditing={() => refs.direccion.current?.focus()}
          value={form.cuit}
          onChangeText={cambiar("cuit")}
          error={errores.cuit}
          required
        />
      </FormSection>

      <FormSection titulo="Ubicación">
        <SelectField
          label="Localidad"
          icon="map-outline"
          value={localidadId}
          options={opciones}
          onChange={(v) => {
            setLocalidadId(v);
            limpiar("localidad_id");
          }}
          placeholder="Elegí la localidad"
          error={errores.localidad_id}
          searchable
          required
        />
        <InputField
          ref={refs.direccion}
          label="Dirección"
          icon="location-outline"
          placeholder="Calle y número"
          returnKeyType="next"
          onSubmitEditing={() => refs.telefono.current?.focus()}
          value={form.direccion}
          onChangeText={cambiar("direccion")}
          error={errores.direccion}
          required
        />
      </FormSection>

      <FormSection titulo="Contacto">
        <InputField
          ref={refs.telefono}
          label="Teléfono"
          icon="call-outline"
          placeholder="Ej: 3874123456"
          keyboardType="phone-pad"
          maxLength={13}
          returnKeyType="next"
          onSubmitEditing={() => refs.email.current?.focus()}
          value={form.telefono}
          onChangeText={cambiar("telefono")}
          error={errores.telefono}
          required
        />
        <InputField
          ref={refs.email}
          label="Email"
          icon="mail-outline"
          placeholder="contacto@empresa.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={guardar}
          value={form.email}
          onChangeText={cambiar("email")}
          error={errores.email}
          required
        />
      </FormSection>
    </FormScreen>
  );
}
