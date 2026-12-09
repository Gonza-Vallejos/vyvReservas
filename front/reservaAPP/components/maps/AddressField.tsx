import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import InputField from "@/components/ui/InputField";
import Button from "@/components/ui/Button";
import { useThemeColor } from "@/components/Themed";
import { buscarDirecciones, centroDeLocalidad, direccionDePunto, Sugerencia } from "@/services/geoService";
import MapaWebView, { MensajeMapa } from "./MapaWebView";
import { Punto } from "./leafletHtml";

const CORRIENTES: Punto = { lat: -27.4692, lng: -58.8306 };

export type ValorDireccion = { texto: string; lat: number | null; lng: number | null };

type Props = {
  label: string;
  placeholder?: string;
  icon?: React.ComponentProps<typeof InputField>["icon"];
  value: string;
  coords: Punto | null;
  localidad?: string;
  onChange: (valor: ValorDireccion) => void;
  error?: string;
  required?: boolean;
};

const textoDe = (s: Sugerencia) => (s.localidad && !s.direccion.includes(s.localidad) ? `${s.direccion}, ${s.localidad}` : s.direccion);

/**
 * Dirección con sugerencias mientras se escribe y "Elegir en el mapa".
 * Escribir a mano borra el punto; elegir una sugerencia o tocar el mapa lo completa.
 */
export default function AddressField({ label, placeholder, icon, value, coords, localidad, onChange, error, required }: Props) {
  const [enfocado, setEnfocado] = useState(false);
  const [resultado, setResultado] = useState<{ texto: string; items: Sugerencia[]; error: string | null }>({ texto: "", items: [], error: null });
  const [mapaAbierto, setMapaAbierto] = useState(false);

  const textMuted = useThemeColor({}, "textMuted");
  const text = useThemeColor({}, "text");
  const primary = useThemeColor({}, "primary");
  const success = useThemeColor({}, "success");
  const surface = useThemeColor({}, "surface");
  const border = useThemeColor({}, "border");

  const texto = String(value || "").trim();
  const debeBuscar = enfocado && !coords && texto.length >= 3;
  const cargando = debeBuscar && resultado.texto !== texto;

  useEffect(() => {
    if (!debeBuscar) return undefined;
    const controlador = new AbortController();
    const espera = setTimeout(() => {
      buscarDirecciones(texto, localidad, controlador.signal)
        .then((items) => setResultado({ texto, items, error: null }))
        .catch((err) => {
          if (controlador.signal.aborted) return;
          setResultado({
            texto,
            items: [],
            error: err?.response?.status === 503 ? "Sugerencias no disponibles: escribí la dirección o elegila en el mapa." : null,
          });
        });
    }, 350);
    return () => {
      clearTimeout(espera);
      controlador.abort();
    };
  }, [debeBuscar, texto, localidad]);

  const sugerencias = debeBuscar && resultado.texto === texto ? resultado.items : [];
  const ayuda = coords
    ? "Ubicación marcada en el mapa ✓"
    : cargando
      ? "Buscando direcciones…"
      : resultado.error && debeBuscar
        ? resultado.error
        : "Escribí calle y número, o elegila en el mapa";

  return (
    <View style={styles.wrap}>
      <InputField
        label={label}
        placeholder={placeholder}
        value={value}
        onChangeText={(t) => onChange({ texto: t, lat: null, lng: null })}
        onFocus={() => setEnfocado(true)}
        onBlur={() => setTimeout(() => setEnfocado(false), 200)}
        icon={icon}
        rightIcon={coords ? "checkmark-circle" : undefined}
        error={error}
        helper={ayuda}
        required={required}
        autoCorrect={false}
      />

      {sugerencias.length > 0 && (
        <View style={[styles.lista, { backgroundColor: surface, borderColor: border }]} accessibilityRole="list">
          {sugerencias.map((s) => (
            <Pressable
              key={`${s.lat},${s.lng},${s.direccion}`}
              style={({ pressed }) => [styles.opcion, { borderBottomColor: border }, pressed && { opacity: 0.6 }]}
              onPress={() => {
                onChange({ texto: textoDe(s), lat: s.lat, lng: s.lng });
                setEnfocado(false);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${s.direccion} ${s.detalle}`}
            >
              <Ionicons name="location-outline" size={18} color={primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.opcionTitulo, { color: text }]}>{s.direccion}</Text>
                {!!s.detalle && <Text style={[styles.opcionDetalle, { color: textMuted }]}>{s.detalle}</Text>}
              </View>
            </Pressable>
          ))}
        </View>
      )}

      <Pressable onPress={() => setMapaAbierto(true)} style={styles.botonMapa} accessibilityRole="button">
        <Ionicons name="map-outline" size={15} color={coords ? success : primary} />
        <Text style={[styles.botonMapaTexto, { color: coords ? success : primary }]}>
          {coords ? "Ver o cambiar en el mapa" : "Elegir en el mapa"}
        </Text>
      </Pressable>

      {mapaAbierto && (
        <SelectorEnMapa
          titulo={label}
          inicial={coords}
          localidad={localidad}
          onCancelar={() => setMapaAbierto(false)}
          onElegir={(v) => {
            onChange(v);
            setMapaAbierto(false);
          }}
        />
      )}
    </View>
  );
}

function SelectorEnMapa({
  titulo,
  inicial,
  localidad,
  onCancelar,
  onElegir,
}: {
  titulo: string;
  inicial: Punto | null;
  localidad?: string;
  onCancelar: () => void;
  onElegir: (v: ValorDireccion) => void;
}) {
  const [centro, setCentro] = useState<Punto | null>(inicial);
  const [punto, setPunto] = useState<Punto | null>(inicial);
  const [direccion, setDireccion] = useState<{ clave: string | null; texto: string }>({ clave: null, texto: "" });

  const background = useThemeColor({}, "background");
  const text = useThemeColor({}, "text");
  const textMuted = useThemeColor({}, "textMuted");
  const border = useThemeColor({}, "border");

  useEffect(() => {
    if (inicial || !localidad) return undefined;
    let activo = true;
    centroDeLocalidad(localidad).then((c) => {
      if (activo) setCentro(c || CORRIENTES);
    });
    return () => {
      activo = false;
    };
  }, [inicial, localidad]);

  const clave = punto ? `${punto.lat.toFixed(5)},${punto.lng.toFixed(5)}` : null;
  useEffect(() => {
    if (!punto) return undefined;
    let activo = true;
    const c = `${punto.lat.toFixed(5)},${punto.lng.toFixed(5)}`;
    direccionDePunto(punto.lat, punto.lng)
      .then((d) => {
        if (activo) setDireccion({ clave: c, texto: d ? [d.direccion, d.localidad].filter(Boolean).join(", ") : "" });
      })
      .catch(() => {
        if (activo) setDireccion({ clave: c, texto: "" });
      });
    return () => {
      activo = false;
    };
  }, [punto]);

  const buscando = Boolean(punto) && direccion.clave !== clave;
  const textoPunto = punto
    ? direccion.clave === clave && direccion.texto
      ? direccion.texto
      : `${punto.lat.toFixed(5)}, ${punto.lng.toFixed(5)}`
    : "";

  // El mapa se arma una sola vez con el centro; los toques se reciben por mensaje.
  const listo = Boolean(centro) || !localidad;
  const centroMapa = centro || CORRIENTES;

  const alMensaje = (m: MensajeMapa) => {
    if (m.tipo === "punto") setPunto({ lat: m.lat, lng: m.lng });
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onCancelar}>
      <SafeAreaView style={[styles.modal, { backgroundColor: background }]}>
        <View style={[styles.modalHead, { borderBottomColor: border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.modalTitulo, { color: text }]}>{titulo}</Text>
            <Text style={[styles.modalSub, { color: textMuted }]}>
              Tocá el mapa en el lugar exacto{localidad ? ` (${localidad})` : ""}.
            </Text>
          </View>
          <Pressable onPress={onCancelar} accessibilityLabel="Cerrar" hitSlop={12}>
            <Ionicons name="close" size={26} color={textMuted} />
          </Pressable>
        </View>

        <View style={{ flex: 1 }}>
          {listo ? (
            <MapaWebView
              config={{ modo: "elegir", centro: inicial || centroMapa, zoom: inicial ? 17 : 14, punto: inicial }}
              onMensaje={alMensaje}
            />
          ) : (
            <View style={styles.cargando}>
              <ActivityIndicator />
            </View>
          )}
        </View>

        <View style={[styles.modalPie, { borderTopColor: border }]}>
          <Text style={[styles.modalDireccion, { color: text }]} numberOfLines={2}>
            {punto ? (buscando ? "Buscando la dirección…" : textoPunto) : "Todavía no marcaste ningún punto."}
          </Text>
          <View style={styles.modalAcciones}>
            <Button variant="secondary" size="sm" onPress={onCancelar}>
              Cancelar
            </Button>
            <Button
              size="sm"
              disabled={!punto || buscando}
              onPress={() => punto && onElegir({ texto: textoPunto, lat: punto.lat, lng: punto.lng })}
            >
              Usar este punto
            </Button>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 6 },
  lista: { borderWidth: 1, borderRadius: 12, marginTop: -6, marginBottom: 8, overflow: "hidden" },
  opcion: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  opcionTitulo: { fontSize: 14, fontWeight: "700" },
  opcionDetalle: { fontSize: 12, marginTop: 1 },
  botonMapa: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4, marginBottom: 8 },
  botonMapaTexto: { fontSize: 13, fontWeight: "700" },
  modal: { flex: 1 },
  modalHead: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  modalTitulo: { fontSize: 18, fontWeight: "800" },
  modalSub: { fontSize: 13, marginTop: 2 },
  cargando: { flex: 1, alignItems: "center", justifyContent: "center" },
  modalPie: { padding: 16, gap: 12, borderTopWidth: StyleSheet.hairlineWidth },
  modalDireccion: { fontSize: 15, fontWeight: "700" },
  modalAcciones: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
});
