import React, { useEffect, useMemo, useRef } from "react";
import { Linking, Platform, StyleProp, View, ViewStyle } from "react-native";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import { ConfigMapa, htmlDelMapa } from "./leafletHtml";

// Origen del documento: OpenStreetMap pide un Referer válido para servir el mapa.
const ORIGEN = "https://vyv-reservas.vercel.app/";

export type MensajeMapa =
  | { tipo: "listo" }
  | { tipo: "error" }
  | { tipo: "punto"; lat: number; lng: number };

type Props = {
  config: ConfigMapa;
  onMensaje?: (mensaje: MensajeMapa) => void;
  style?: StyleProp<ViewStyle>;
};

const leer = (texto: string): MensajeMapa | null => {
  try {
    const m = JSON.parse(texto);
    return m && typeof m.tipo === "string" ? (m as MensajeMapa) : null;
  } catch {
    return null;
  }
};

/** Mapa de OpenStreetMap (Leaflet) dentro de un WebView; en web, dentro de un iframe. */
export default function MapaWebView({ config, onMensaje, style }: Props) {
  // El HTML solo cambia si cambia la configuración (cambiarlo recarga el mapa).
  const clave = JSON.stringify(config);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => htmlDelMapa(config), [clave]);
  const iframe = useRef<any>(null);
  const alAvisar = useRef(onMensaje);
  alAvisar.current = onMensaje;

  useEffect(() => {
    if (Platform.OS !== "web") return undefined;
    const escuchar = (e: MessageEvent) => {
      if (!iframe.current || e.source !== iframe.current.contentWindow) return;
      const m = typeof e.data === "string" ? leer(e.data) : null;
      if (m) alAvisar.current?.(m);
    };
    window.addEventListener("message", escuchar);
    return () => window.removeEventListener("message", escuchar);
  }, []);

  if (Platform.OS === "web") {
    return (
      <View style={[{ flex: 1, overflow: "hidden" }, style]}>
        {React.createElement("iframe", {
          ref: iframe,
          srcDoc: html,
          title: "Mapa",
          sandbox: "allow-scripts allow-popups",
          style: { border: 0, width: "100%", height: "100%" },
        })}
      </View>
    );
  }

  return (
    <View style={[{ flex: 1, overflow: "hidden" }, style]}>
      <WebView
        originWhitelist={["*"]}
        source={{ html, baseUrl: ORIGEN }}
        onMessage={(e: WebViewMessageEvent) => {
          const m = leer(e.nativeEvent.data);
          if (m) onMensaje?.(m);
        }}
        // Los enlaces (ej. créditos de OpenStreetMap) se abren afuera, no dentro del mapa.
        onShouldStartLoadWithRequest={(req) => {
          if (req.url.startsWith(ORIGEN) || req.url.startsWith("about:")) return true;
          if (req.url.startsWith("http")) Linking.openURL(req.url).catch(() => {});
          return false;
        }}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        style={{ flex: 1, backgroundColor: "transparent" }}
      />
    </View>
  );
}
