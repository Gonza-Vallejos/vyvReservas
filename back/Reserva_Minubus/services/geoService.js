/**
 * Direcciones y mapas con OpenStreetMap.
 *
 *  - Sugerencias de calles y "qué hay en este punto del mapa": Photon (komoot),
 *    sin clave. PHOTON_URL permite usar un servidor propio.
 *  - Recorrido más corto: OpenRouteService (clave gratis en ORS_API_KEY).
 *    Sin clave se ordenan las paradas con una heurística y el trazado se pide
 *    al servidor público de OSRM.
 *
 * El backend hace de intermediario: cachea, limita y no expone claves.
 */
const appLogger = require("../utils/logger");
const { Op } = require("sequelize");

const PHOTON_URL = () => (process.env.PHOTON_URL || "https://photon.komoot.io").replace(/\/+$/, "");
const ORS_URL = () => (process.env.ORS_URL || "https://api.openrouteservice.org").replace(/\/+$/, "");
const OSRM_URL = () => (process.env.OSRM_URL || "https://router.project-osrm.org").replace(/\/+$/, "");
const ORS_KEY = () => process.env.ORS_API_KEY || "";
const TIMEOUT_MS = 8000;
const USER_AGENT = "vyv-reservas/1.0 (+https://vyv-reservas.vercel.app)";

// Argentina: oeste, sur, este, norte.
const BBOX_AR = "-73.6,-55.1,-53.6,-21.7";

/* ----------------------------- caché simple ----------------------------- */
const cache = new Map();
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_ENTRADAS = 2000;
const cacheGet = (k) => {
  const e = cache.get(k);
  if (!e) return undefined;
  if (e.exp < Date.now()) { cache.delete(k); return undefined; }
  return e.v;
};
const cacheSet = (k, v) => {
  if (cache.size >= MAX_ENTRADAS) cache.delete(cache.keys().next().value);
  cache.set(k, { v, exp: Date.now() + TTL_MS });
  return v;
};

class GeoError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
    this.code = "GEO_SERVICIO_NO_DISPONIBLE";
  }
}

const pedirJson = async (url, opciones = {}) => {
  let res;
  try {
    res = await fetch(url, {
      ...opciones,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...(opciones.headers || {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new GeoError(`No se pudo contactar el servicio de mapas (${error.name})`);
  }
  if (!res.ok) {
    const texto = await res.text().catch(() => "");
    throw new GeoError(`El servicio de mapas respondió ${res.status}: ${texto.slice(0, 200)}`);
  }
  return res.json();
};

/* ------------------------------ geocodificación ------------------------------ */

const redondear = (n) => Math.round(Number(n) * 1e6) / 1e6;

/** Convierte un resultado de Photon en { direccion, detalle, localidad, lat, lng }. */
const aSugerencia = (f) => {
  const p = f.properties || {};
  const [lng, lat] = f.geometry?.coordinates || [];
  const localidad = p.city || p.town || p.village || p.locality || p.district || p.county || null;
  const calle = p.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ""}` : null;
  const nombre = p.name && p.name !== p.street ? p.name : null;
  const direccion = [nombre, calle].filter(Boolean).join(", ") || localidad || p.state || "Sin nombre";
  const detalle = [localidad !== direccion ? localidad : null, p.state].filter(Boolean).join(", ");
  return { direccion, detalle, localidad, lat: redondear(lat), lng: redondear(lng) };
};

const sinAcentos = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const esArgentina = (f) => !f.properties?.countrycode || f.properties.countrycode === "AR";

class GeoService {
  constructor() {
    this.GeoError = GeoError;
  }

  /** Provincia de una localidad cargada en la base (para no confundir "San Roque" con la de Paraguay). */
  async provinciaDe(nombre) {
    const clave = `prov:${sinAcentos(nombre)}`;
    const enCache = cacheGet(clave);
    if (enCache !== undefined) return enCache;
    try {
      const { Localidad, Provincia } = require("../models");
      const loc = await Localidad.findOne({
        where: { nombre: { [Op.iLike]: String(nombre).trim() } },
        include: [{ model: Provincia, attributes: ["nombre"] }],
      });
      return cacheSet(clave, loc?.Provincium?.nombre || loc?.Provincia?.nombre || null);
    } catch (error) {
      appLogger.warn("geo_provincia_error", { error: error.message });
      return null;
    }
  }

  /** Centro aproximado de una localidad (para orientar las búsquedas). */
  async centroDeLocalidad(nombre) {
    const limpio = String(nombre || "").trim();
    if (!limpio) return null;
    const clave = `loc:${limpio.toLowerCase()}`;
    const enCache = cacheGet(clave);
    if (enCache !== undefined) return enCache;
    const provincia = await this.provinciaDe(limpio);
    const params = new URLSearchParams({ q: provincia ? `${limpio}, ${provincia}` : limpio, limit: "5", bbox: BBOX_AR });
    params.append("osm_tag", "place");
    try {
      const data = await pedirJson(`${PHOTON_URL()}/api/?${params}`);
      const candidatos = (data.features || []).filter(esArgentina);
      const f = candidatos.find((c) => provincia && sinAcentos(c.properties?.state) === sinAcentos(provincia)) || candidatos[0];
      return cacheSet(clave, f ? { lat: redondear(f.geometry.coordinates[1]), lng: redondear(f.geometry.coordinates[0]) } : null);
    } catch (error) {
      appLogger.warn("geo_localidad_error", { localidad: limpio, error: error.message });
      return null;
    }
  }

  /**
   * Sugerencias para lo que el usuario va escribiendo.
   * @param {string} texto
   * @param {{ cerca?: string }} opciones  `cerca`: localidad para priorizar resultados.
   */
  async buscar(texto, { cerca } = {}) {
    const q = String(texto || "").trim();
    if (q.length < 3) return [];
    const clave = `q:${q.toLowerCase()}|${String(cerca || "").toLowerCase()}`;
    const enCache = cacheGet(clave);
    if (enCache !== undefined) return enCache;

    const params = new URLSearchParams({ q, limit: "6", bbox: BBOX_AR });
    const centro = cerca ? await this.centroDeLocalidad(cerca) : null;
    if (centro) {
      params.set("lat", String(centro.lat));
      params.set("lon", String(centro.lng));
      params.set("location_bias_scale", "0.5");
      params.set("zoom", "13");
    }
    const data = await pedirJson(`${PHOTON_URL()}/api/?${params}`);
    const vistas = new Set();
    const sugerencias = (data.features || [])
      .filter(esArgentina)
      .map(aSugerencia)
      .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng))
      .filter((s) => {
        const k = `${s.direccion}|${s.detalle}`;
        if (vistas.has(k)) return false;
        vistas.add(k);
        return true;
      });
    return cacheSet(clave, sugerencias);
  }

  /** Dirección del punto elegido en el mapa. */
  async direccionDePunto(lat, lng) {
    const clave = `r:${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;
    const enCache = cacheGet(clave);
    if (enCache !== undefined) return enCache;
    const params = new URLSearchParams({ lat: String(lat), lon: String(lng), limit: "1" });
    const data = await pedirJson(`${PHOTON_URL()}/reverse?${params}`);
    const f = data.features?.[0];
    const resultado = f
      ? { ...aSugerencia(f), lat: redondear(lat), lng: redondear(lng) }
      : { direccion: `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`, detalle: "", localidad: null, lat: redondear(lat), lng: redondear(lng) };
    return cacheSet(clave, resultado);
  }

  /** Coordenadas de una dirección escrita a mano (datos viejos sin coordenadas). */
  async ubicarTexto(texto, localidad) {
    const t = String(texto || "").trim();
    if (!t) return null;
    // Si la "dirección" es la localidad misma, el punto es el centro de la localidad.
    if (localidad && t.toLowerCase() === String(localidad).trim().toLowerCase()) {
      const c = await this.centroDeLocalidad(localidad);
      return c ? { ...c, aproximado: true } : null;
    }
    try {
      const [primera] = await this.buscar(localidad && !t.toLowerCase().includes(String(localidad).toLowerCase()) ? `${t}, ${localidad}` : t, { cerca: localidad });
      if (primera) return { lat: primera.lat, lng: primera.lng, aproximado: true };
    } catch (error) {
      appLogger.warn("geo_ubicar_texto_error", { error: error.message });
    }
    const c = localidad ? await this.centroDeLocalidad(localidad) : null;
    return c ? { ...c, aproximado: true } : null;
  }

  /* ------------------------------- recorridos ------------------------------- */

  tieneOptimizador() {
    return Boolean(ORS_KEY());
  }

  /**
   * Orden óptimo de paradas con OpenRouteService (VROOM).
   * @param {Array<{lat,lng}>} puntos
   * @param {{ inicio?: {lat,lng}, fin?: {lat,lng} }} extremos  sin inicio/fin el recorrido es abierto.
   * @returns {Promise<number[]>} índices de `puntos` en el orden a recorrer.
   */
  async ordenOptimo(puntos, { inicio, fin } = {}) {
    const vehiculo = { id: 1, profile: "driving-car" };
    if (inicio) vehiculo.start = [inicio.lng, inicio.lat];
    if (fin) vehiculo.end = [fin.lng, fin.lat];
    const data = await pedirJson(`${ORS_URL()}/optimization`, {
      method: "POST",
      headers: { Authorization: ORS_KEY(), "Content-Type": "application/json" },
      body: JSON.stringify({
        jobs: puntos.map((p, i) => ({ id: i + 1, location: [p.lng, p.lat] })),
        vehicles: [vehiculo],
      }),
    });
    const orden = (data.routes?.[0]?.steps || []).filter((s) => s.type === "job").map((s) => s.job - 1);
    if (orden.length !== puntos.length) throw new GeoError("El optimizador no ubicó todas las paradas");
    return orden;
  }

  /**
   * Trazado por calles para una secuencia de puntos.
   * @returns {Promise<{ coordenadas: number[][], distanciaKm: number|null, duracionMin: number|null, fuente: string }>}
   */
  async trazado(puntos) {
    if (puntos.length < 2) {
      return { coordenadas: puntos.map((p) => [p.lng, p.lat]), distanciaKm: 0, duracionMin: 0, fuente: "ninguna" };
    }
    const resumen = (metros, segundos) => ({
      distanciaKm: Math.round(metros / 100) / 10,
      duracionMin: Math.round(segundos / 60),
    });
    if (ORS_KEY()) {
      try {
        const data = await pedirJson(`${ORS_URL()}/v2/directions/driving-car/geojson`, {
          method: "POST",
          headers: { Authorization: ORS_KEY(), "Content-Type": "application/json" },
          body: JSON.stringify({ coordinates: puntos.map((p) => [p.lng, p.lat]) }),
        });
        const f = data.features?.[0];
        if (f) return { coordenadas: f.geometry.coordinates, ...resumen(f.properties.summary.distance, f.properties.summary.duration), fuente: "openrouteservice" };
      } catch (error) {
        appLogger.warn("geo_trazado_ors_error", { error: error.message });
      }
    }
    try {
      const lista = puntos.map((p) => `${p.lng},${p.lat}`).join(";");
      const data = await pedirJson(`${OSRM_URL()}/route/v1/driving/${lista}?overview=full&geometries=geojson`);
      const r = data.routes?.[0];
      if (r) return { coordenadas: r.geometry.coordinates, ...resumen(r.distance, r.duration), fuente: "osrm" };
    } catch (error) {
      appLogger.warn("geo_trazado_osrm_error", { error: error.message });
    }
    // Sin servicio: líneas rectas entre paradas.
    return { coordenadas: puntos.map((p) => [p.lng, p.lat]), distanciaKm: null, duracionMin: null, fuente: "lineas-rectas" };
  }
}

module.exports = new GeoService();
module.exports.GeoError = GeoError;
