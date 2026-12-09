/**
 * Recorrido de un viaje: en qué orden levantar a los pasajeros en el origen
 * y en qué orden dejarlos en el destino, con el trazado por calles.
 *
 * Tramo 1 (subidas): recorrido abierto que termina yendo hacia el destino.
 * Tramo 2 (bajadas): empieza en la última subida y termina en la última bajada.
 * Pasajeros con la misma dirección comparten parada.
 */
const { Viajes, Reserva, Pasajeros, MedioTransporte, Empresa } = require("../models");
const geoService = require("./geoService");
const { ordenarParadas, enlacesGoogleMaps } = require("../utils/rutas");
const appLogger = require("../utils/logger");
const { NotFoundError } = require("../utils/AppError");

const conCoordenadas = (lat, lng) =>
  lat !== null && lat !== undefined && lng !== null && lng !== undefined
    ? { lat: Number(lat), lng: Number(lng), aproximado: false }
    : null;

/** Agrupa pasajeros que suben (o bajan) en el mismo punto. */
const agruparEnParadas = (items) => {
  const paradas = new Map();
  for (const it of items) {
    const clave = `${it.punto.lat.toFixed(5)},${it.punto.lng.toFixed(5)}`;
    if (!paradas.has(clave)) {
      paradas.set(clave, { lat: it.punto.lat, lng: it.punto.lng, aproximado: it.punto.aproximado, direccion: it.direccion, pasajeros: [] });
    }
    const parada = paradas.get(clave);
    parada.aproximado = parada.aproximado && it.punto.aproximado;
    parada.pasajeros.push(it.pasajero);
  }
  return [...paradas.values()];
};

class RecorridoService {
  async _ordenar(paradas, extremos) {
    if (paradas.length <= 1) return { orden: paradas.map((_, i) => i), metodo: "directo" };
    if (geoService.tieneOptimizador()) {
      try {
        return { orden: await geoService.ordenOptimo(paradas, extremos), metodo: "openrouteservice" };
      } catch (error) {
        appLogger.warn("recorrido_optimizador_error", { error: error.message });
      }
    }
    return { orden: ordenarParadas(paradas, extremos), metodo: "aproximado" };
  }

  async getRecorrido(viajeId) {
    const viaje = await Viajes.findOne({
      where: { id: viajeId, eliminado: "no" },
      include: [{ model: MedioTransporte, attributes: ["id", "nombre", "patente"], include: [{ model: Empresa, attributes: ["id", "nombre"] }] }],
    });
    if (!viaje) throw new NotFoundError("Viaje");

    const reservas = await Reserva.findAll({
      where: { viajes_id: viajeId, eliminado: "no" },
      attributes: ["id"],
      include: [{ model: Pasajeros, where: { eliminado: "no" }, required: true }],
    });

    const [centroOrigen, centroDestino] = await Promise.all([
      geoService.centroDeLocalidad(viaje.origenLocalidad),
      geoService.centroDeLocalidad(viaje.destinoLocalidad),
    ]);

    const subidas = [];
    const bajadas = [];
    const sinUbicacion = [];
    for (const r of reservas) {
      for (const p of r.Pasajeros) {
        const pasajero = { id: p.id, nombre: p.nombre, apellido: p.apellido, asiento: p.numeroAsiento, reservaId: r.id };
        const textoSubida = p.ubicacionOrigen || viaje.origenLocalidad;
        const textoBajada = p.ubicacionDestino || viaje.destinoLocalidad;
        const [puntoSubida, puntoBajada] = await Promise.all([
          conCoordenadas(p.origenLat, p.origenLng) || geoService.ubicarTexto(textoSubida, viaje.origenLocalidad),
          conCoordenadas(p.destinoLat, p.destinoLng) || geoService.ubicarTexto(textoBajada, viaje.destinoLocalidad),
        ]);
        if (puntoSubida) subidas.push({ punto: puntoSubida, direccion: textoSubida, pasajero });
        else sinUbicacion.push({ ...pasajero, tipo: "subida", direccion: textoSubida });
        if (puntoBajada) bajadas.push({ punto: puntoBajada, direccion: textoBajada, pasajero });
        else sinUbicacion.push({ ...pasajero, tipo: "bajada", direccion: textoBajada });
      }
    }

    const paradasSubida = agruparEnParadas(subidas);
    const paradasBajada = agruparEnParadas(bajadas);

    const tramoSubidas = await this._ordenar(paradasSubida, { fin: centroDestino || undefined });
    const ultimaSubida = paradasSubida[tramoSubidas.orden[tramoSubidas.orden.length - 1]] || centroOrigen;
    const tramoBajadas = await this._ordenar(paradasBajada, { inicio: ultimaSubida || undefined });

    const paradas = [
      ...tramoSubidas.orden.map((i) => ({ ...paradasSubida[i], tipo: "subida" })),
      ...tramoBajadas.orden.map((i) => ({ ...paradasBajada[i], tipo: "bajada" })),
    ].map((p, i) => ({ orden: i + 1, ...p }));

    const trazado = await geoService.trazado(paradas);
    const metodo = [tramoSubidas.metodo, tramoBajadas.metodo].includes("aproximado") ? "aproximado"
      : [tramoSubidas.metodo, tramoBajadas.metodo].includes("openrouteservice") ? "openrouteservice" : "directo";

    return {
      viaje: {
        id: viaje.id,
        origenLocalidad: viaje.origenLocalidad,
        destinoLocalidad: viaje.destinoLocalidad,
        fechaViaje: viaje.fechaViaje,
        horarioSalida: viaje.horarioSalida,
        unidad: viaje.MedioTransporte ? { nombre: viaje.MedioTransporte.nombre, patente: viaje.MedioTransporte.patente } : null,
        empresa: viaje.MedioTransporte?.Empresa ? { id: viaje.MedioTransporte.Empresa.id, nombre: viaje.MedioTransporte.Empresa.nombre } : null,
      },
      origen: centroOrigen,
      destino: centroDestino,
      paradas,
      sinUbicacion,
      trazado: { tipo: "LineString", coordenadas: trazado.coordenadas, fuente: trazado.fuente },
      distanciaKm: trazado.distanciaKm,
      duracionMin: trazado.duracionMin,
      optimizacion: metodo,
      enlacesGoogleMaps: enlacesGoogleMaps(paradas),
    };
  }
}

module.exports = new RecorridoService();
