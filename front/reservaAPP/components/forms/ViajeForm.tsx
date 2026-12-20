import React, { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, Alert, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useThemeColor } from "@/components/Themed";
import {
  Button,
  DateTimeField,
  FeedbackBanner,
  FormScreen,
  FormSection,
  InputField,
  SelectField,
} from "@/components/ui";
import type { Opcion } from "@/components/ui";
import {
  crearViaje,
  actualizarViaje,
  obtenerViajesId,
  obtenerLocalidades,
  obtenerViajesPorChofer,
  existeReservaViaje,
} from "@/services/viajeServices";
import { obtenerUsuariosChoferPorEmpresa } from "@/services/usuarioService";
import { obtenerTransportePorEmpresa, obtenerViajesPorTransporte } from "@/services/transporteService";
import { isoLocal } from "@/utils/fechas";

type Chofer = { id: number; nombre: string; apellido: string; UsuarioEmpresas?: { id: number }[] };
type Transporte = { id: number; nombre: string; patente: string; cantLugares?: number };
type Errores = Partial<Record<"origen" | "destino" | "fecha" | "hora" | "precio" | "chofer" | "transporte", string>>;

const avisar = (titulo: string, mensaje?: string) =>
  Platform.OS === "web" ? window.alert(mensaje ? `${titulo}\n${mensaje}` : titulo) : Alert.alert(titulo, mensaje);

const dos = (n: number) => String(n).padStart(2, "0");

/** Formulario único para crear y editar viajes. */
export default function ViajeForm({ viajeId }: { viajeId?: number }) {
  const editando = !!viajeId;
  const { userInfo } = useAuth();
  const router = useRouter();
  const primary = useThemeColor({}, "primary");
  const textMuted = useThemeColor({}, "textMuted");
  const warning = useThemeColor({}, "warning");

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorCarga, setErrorCarga] = useState("");
  const [errores, setErrores] = useState<Errores>({});
  const [errorApi, setErrorApi] = useState("");

  const [localidades, setLocalidades] = useState<string[]>([]);
  const [choferes, setChoferes] = useState<Chofer[]>([]);
  const [transportes, setTransportes] = useState<Transporte[]>([]);
  const [tieneReservas, setTieneReservas] = useState(false);

  const [origen, setOrigen] = useState<string | null>(null);
  const [destino, setDestino] = useState<string | null>(null);
  const [fecha, setFecha] = useState<Date | null>(null);
  const [hora, setHora] = useState<Date | null>(null);
  const [precio, setPrecio] = useState("");
  const [choferId, setChoferId] = useState<number | null>(null); // id de UsuarioEmpresa
  const [transporteId, setTransporteId] = useState<number | null>(null);

  const [agendaChofer, setAgendaChofer] = useState<any[] | null>(null);
  const [agendaTransporte, setAgendaTransporte] = useState<any[] | null>(null);

  useEffect(() => {
    const cargar = async () => {
      const empresaId = userInfo?.empresa_id;
      if (!empresaId) {
        setErrorCarga("No se pudo obtener la empresa de tu usuario.");
        setCargando(false);
        return;
      }
      try {
        const [locs, chs, trs] = await Promise.all([
          obtenerLocalidades().catch(() => []),
          obtenerUsuariosChoferPorEmpresa(empresaId).catch(() => []),
          obtenerTransportePorEmpresa(empresaId).catch(() => []),
        ]);
        setLocalidades(
          Array.from(new Set<string>(locs.map((l: any) => String(l.nombre)).filter(Boolean))).sort((a, b) => a.localeCompare(b))
        );
        setChoferes(chs);
        setTransportes(trs);

        if (viajeId) {
          const v = await obtenerViajesId(viajeId);
          setOrigen(v.origenLocalidad);
          setDestino(v.destinoLocalidad);
          setPrecio(String(Number(v.precio ?? 0)));
          setChoferId(v.usuarioEmpresa_id ?? null);
          setTransporteId(v.medioTransporte_id ?? null);
          const [y, m, d] = String(v.fechaViaje).slice(0, 10).split("-").map(Number);
          setFecha(new Date(y, m - 1, d));
          const [h, mi] = String(v.horarioSalida ?? "00:00").split(":").map(Number);
          const hh = new Date();
          hh.setHours(h || 0, mi || 0, 0, 0);
          setHora(hh);
          setTieneReservas(await existeReservaViaje(viajeId).catch(() => false));
        }
      } catch {
        setErrorCarga("No pudimos cargar los datos del viaje. Revisá tu conexión.");
      } finally {
        setCargando(false);
      }
    };
    cargar();
  }, [userInfo?.empresa_id, viajeId]);

  // Viajes asignados al chofer y al transporte elegidos (para avisar superposiciones).
  const choferElegido = choferes.find((c) => c.UsuarioEmpresas?.[0]?.id === choferId);
  useEffect(() => {
    setAgendaChofer(null);
    if (!choferElegido) return;
    obtenerViajesPorChofer(choferElegido.id).then(setAgendaChofer).catch(() => setAgendaChofer(null));
  }, [choferElegido?.id]);
  useEffect(() => {
    setAgendaTransporte(null);
    if (!transporteId) return;
    obtenerViajesPorTransporte(transporteId).then(setAgendaTransporte).catch(() => setAgendaTransporte(null));
  }, [transporteId]);

  const opcionesLocalidad = (actual: string | null): Opcion<string>[] => {
    const lista = actual && !localidades.includes(actual) ? [actual, ...localidades] : localidades;
    return lista.map((l) => ({ value: l, label: l }));
  };
  const opcionesChofer: Opcion<number>[] = useMemo(
    () =>
      choferes
        .filter((c) => c.UsuarioEmpresas?.[0]?.id)
        .map((c) => ({ value: c.UsuarioEmpresas![0].id, label: `${c.nombre} ${c.apellido}` })),
    [choferes]
  );
  const opcionesTransporte: Opcion<number>[] = useMemo(
    () =>
      transportes.map((t) => ({
        value: t.id,
        label: t.nombre,
        sublabel: [t.patente, t.cantLugares ? `${t.cantLugares} lugares` : null].filter(Boolean).join(" · "),
      })),
    [transportes]
  );

  const avisoAgenda = (agenda: any[] | null, quien: string, onVer: () => void) => {
    if (!agenda) return undefined;
    const dia = fecha ? isoLocal(fecha) : null;
    const mismoDia = dia
      ? agenda.filter((v) => String(v.fechaViaje).slice(0, 10) === dia && v.id !== viajeId).length
      : 0;
    const texto = mismoDia
      ? `Ojo: ${quien} ya tiene ${mismoDia} viaje${mismoDia === 1 ? "" : "s"} ese día.`
      : `${agenda.length} viaje${agenda.length === 1 ? "" : "s"} asignado${agenda.length === 1 ? "" : "s"} en total.`;
    return (
      <Text style={[styles.helper, { color: mismoDia ? warning : textMuted }]}>
        {texto}{" "}
        {agenda.length > 0 && (
          <Text style={{ color: primary, fontWeight: "800" }} onPress={onVer}>
            Ver viajes
          </Text>
        )}
      </Text>
    );
  };

  const verViajes = (agenda: any[] | null) => () =>
    router.push({ pathname: "/pantallas/viajesChofer", params: { viajes: JSON.stringify(agenda ?? []) } });

  const validar = (): Errores => {
    const e: Errores = {};
    if (!origen) e.origen = "Elegí el origen";
    if (!destino) e.destino = "Elegí el destino";
    else if (origen && destino === origen) e.destino = "El destino tiene que ser distinto del origen";
    if (!fecha) e.fecha = "Elegí la fecha";
    if (!hora) e.hora = "Elegí la hora de salida";
    const p = Number(precio.replace(",", "."));
    if (!precio.trim() || !isFinite(p) || p <= 0) e.precio = "Ingresá un precio mayor a 0";
    if (!choferId) e.chofer = "Elegí el chofer";
    if (!transporteId) e.transporte = "Elegí el transporte";
    return e;
  };

  const guardar = async () => {
    setErrorApi("");
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length > 0) return;

    const datos = {
      origenLocalidad: origen!,
      destinoLocalidad: destino!,
      horarioSalida: `${dos(hora!.getHours())}:${dos(hora!.getMinutes())}:00`,
      fechaViaje: isoLocal(fecha!),
      precio: Number(precio.replace(",", ".")),
      usuarioEmpresa_id: choferId!,
      medioTransporte_id: transporteId!,
    };

    setGuardando(true);
    try {
      if (editando) await actualizarViaje(viajeId!, datos);
      else await crearViaje(datos);
      avisar(editando ? "Viaje actualizado" : "Viaje creado");
      router.back();
    } catch (err: any) {
      const lista = err?.response?.data?.errors;
      setErrorApi(
        Array.isArray(lista) && lista.length
          ? lista.map((x: any) => x.msg).join("\n")
          : err?.response?.data?.message || "No se pudo guardar el viaje. Intentá de nuevo."
      );
    } finally {
      setGuardando(false);
    }
  };

  const limpiar = (campo: keyof Errores) => setErrores((e) => ({ ...e, [campo]: undefined }));

  if (cargando) {
    return (
      <View style={styles.centro}>
        <ActivityIndicator size="large" color={primary} />
      </View>
    );
  }

  if (errorCarga) {
    return (
      <View style={styles.centro}>
        <FeedbackBanner type="error" message={errorCarga} />
      </View>
    );
  }

  return (
    <FormScreen
      footer={
        <Button variant="primary" size="lg" fullWidth loading={guardando} onPress={guardar}>
          {editando ? "Guardar cambios" : "Crear viaje"}
        </Button>
      }
    >
      {!!errorApi && <FeedbackBanner type="error" message={errorApi} onDismiss={() => setErrorApi("")} />}

      <FormSection
        titulo="Recorrido"
        descripcion={tieneReservas ? "El viaje ya tiene reservas: el origen y el destino no se pueden cambiar." : undefined}
      >
        <SelectField
          label="Origen"
          icon="location-outline"
          value={origen}
          options={opcionesLocalidad(origen)}
          onChange={(v) => {
            setOrigen(v);
            limpiar("origen");
          }}
          placeholder="¿Desde dónde sale?"
          error={errores.origen}
          disabled={tieneReservas}
          searchable
          required
        />
        <SelectField
          label="Destino"
          icon="flag-outline"
          value={destino}
          options={opcionesLocalidad(destino)}
          onChange={(v) => {
            setDestino(v);
            limpiar("destino");
          }}
          placeholder="¿Hasta dónde va?"
          error={errores.destino}
          disabled={tieneReservas}
          searchable
          required
        />
      </FormSection>

      <FormSection titulo="Salida">
        <View style={styles.fila}>
          <View style={{ flex: 1 }}>
            <DateTimeField
              label="Fecha"
              modo="fecha"
              value={fecha}
              onChange={(d) => {
                setFecha(d);
                limpiar("fecha");
              }}
              minimumDate={editando ? undefined : new Date()}
              error={errores.fecha}
              required
            />
          </View>
          <View style={{ flex: 1 }}>
            <DateTimeField
              label="Hora"
              modo="hora"
              value={hora}
              onChange={(d) => {
                setHora(d);
                limpiar("hora");
              }}
              error={errores.hora}
              required
            />
          </View>
        </View>
        <InputField
          label="Precio por pasajero"
          icon="cash-outline"
          placeholder="Ej: 15000"
          keyboardType="decimal-pad"
          value={precio}
          onChangeText={(t) => {
            setPrecio(t.replace(/[^\d.,]/g, ""));
            limpiar("precio");
          }}
          error={errores.precio}
          required
        />
      </FormSection>

      <FormSection titulo="Chofer y unidad">
        <SelectField
          label="Chofer"
          icon="person-outline"
          value={choferId}
          options={opcionesChofer}
          onChange={(v) => {
            setChoferId(v);
            limpiar("chofer");
          }}
          placeholder="Elegí un chofer"
          vacio="Tu empresa no tiene choferes cargados."
          error={errores.chofer}
          helper={avisoAgenda(agendaChofer, "el chofer", verViajes(agendaChofer))}
          required
        />
        <SelectField
          label="Transporte"
          icon="bus-outline"
          value={transporteId}
          options={opcionesTransporte}
          onChange={(v) => {
            setTransporteId(v);
            limpiar("transporte");
          }}
          placeholder="Elegí una unidad"
          vacio="Tu empresa no tiene transportes cargados."
          error={errores.transporte}
          helper={avisoAgenda(agendaTransporte, "la unidad", verViajes(agendaTransporte))}
          required
        />
      </FormSection>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  fila: { flexDirection: "row", gap: 12 },
  helper: { fontSize: 12, marginTop: 4, fontWeight: "600" },
});
