/**
 * Página HTML con un mapa Leaflet (OpenStreetMap) para mostrar dentro de un WebView.
 * Sin claves ni dependencias nativas: el mismo mapa que usa la web.
 *
 * Modos:
 *  - "elegir":    tocar el mapa marca un punto y avisa { tipo: "punto", lat, lng }.
 *  - "recorrido": dibuja el trazado y las paradas numeradas (verde = sube, rojo = baja).
 *
 * El mapa avisa a la app con window.ReactNativeWebView.postMessage (o parent.postMessage en web).
 */

export type Punto = { lat: number; lng: number };

export type ParadaMapa = Punto & {
  orden: number;
  tipo: "subida" | "bajada";
  aproximado?: boolean;
  etiqueta: string;
};

export type ConfigMapa =
  | { modo: "elegir"; centro: Punto; zoom?: number; punto?: Punto | null }
  | { modo: "recorrido"; paradas: ParadaMapa[]; linea: [number, number][] };

// Leaflet 1.9.4 desde unpkg, con integridad (SRI) para que no se pueda alterar.
const LEAFLET_CSS = `<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="" />`;
const LEAFLET_JS = `<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>`;

/** JSON seguro para incrustar dentro de <script>. */
const json = (valor: unknown) => JSON.stringify(valor).replace(/</g, "\\u003c");

export const htmlDelMapa = (config: ConfigMapa) => `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
${LEAFLET_CSS}
<style>
  html, body, #mapa { height: 100%; margin: 0; padding: 0; }
  .pin { display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%;
         border: 3px solid #fff; color: #fff; font: 800 13px/1 -apple-system, Roboto, sans-serif; box-shadow: 0 2px 6px rgba(0,0,0,.35); }
  .subida { background: #16a34a; } .bajada { background: #dc2626; } .aprox { border-style: dashed; }
  .error { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; text-align: center;
           padding: 24px; font: 600 15px -apple-system, Roboto, sans-serif; color: #475569; background: #f8fafc; }
</style>
</head>
<body>
<div id="mapa"></div>
${LEAFLET_JS}
<script>
(function () {
  var config = ${json(config)};
  function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function avisar(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent) window.parent.postMessage(s, "*");
  }
  if (typeof L === "undefined") {
    document.body.innerHTML = '<div class="error">No se pudo cargar el mapa. Revisá la conexión a internet.</div>';
    avisar({ tipo: "error" });
    return;
  }
  var mapa = L.map("mapa", { zoomControl: true, attributionControl: true });
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(mapa);

  if (config.modo === "elegir") {
    var marca = null;
    function marcar(lat, lng) {
      if (marca) marca.setLatLng([lat, lng]);
      else marca = L.circleMarker([lat, lng], { radius: 10, color: "#fff", weight: 3, fillColor: "#ef4444", fillOpacity: 1 }).addTo(mapa);
    }
    mapa.setView([config.centro.lat, config.centro.lng], config.zoom || 14);
    if (config.punto) marcar(config.punto.lat, config.punto.lng);
    mapa.on("click", function (e) {
      marcar(e.latlng.lat, e.latlng.lng);
      avisar({ tipo: "punto", lat: e.latlng.lat, lng: e.latlng.lng });
    });
  } else {
    var limites = [];
    if (config.linea && config.linea.length > 1) {
      L.polyline(config.linea, { color: "#2563eb", weight: 5, opacity: 0.8 }).addTo(mapa);
    }
    config.paradas.forEach(function (p) {
      var icono = L.divIcon({
        className: "",
        html: '<span class="pin ' + (p.tipo === "bajada" ? "bajada" : "subida") + (p.aproximado ? " aprox" : "") + '">' + Number(p.orden) + "</span>",
        iconSize: [28, 28], iconAnchor: [14, 14]
      });
      L.marker([p.lat, p.lng], { icon: icono }).addTo(mapa)
        .bindPopup("<b>" + p.orden + ". " + (p.tipo === "subida" ? "Sube" : "Baja") + "</b><br>" + esc(p.etiqueta));
      limites.push([p.lat, p.lng]);
    });
    if (limites.length) mapa.fitBounds(limites, { padding: [36, 36], maxZoom: 16 });
    else mapa.setView([-27.4692, -58.8306], 12);
  }
  avisar({ tipo: "listo" });
})();
</script>
</body>
</html>`;
