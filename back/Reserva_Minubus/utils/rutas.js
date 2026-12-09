/**
 * Utilidades de recorridos sin servicios externos.
 */

const RADIO_TIERRA_KM = 6371;
const rad = (g) => (g * Math.PI) / 180;

/** Distancia en línea recta entre dos puntos {lat,lng}, en km. */
const distanciaKm = (a, b) => {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RADIO_TIERRA_KM * Math.asin(Math.sqrt(h));
};

/** Largo de recorrer `orden` (índices de `puntos`), con inicio y fin opcionales. */
const largo = (puntos, orden, { inicio, fin } = {}) => {
  const seq = [...(inicio ? [inicio] : []), ...orden.map((i) => puntos[i]), ...(fin ? [fin] : [])];
  let total = 0;
  for (let i = 1; i < seq.length; i++) total += distanciaKm(seq[i - 1], seq[i]);
  return total;
};

/**
 * Orden aproximado del recorrido más corto: vecino más cercano + mejora 2-opt.
 * Con `inicio`, se parte de ahí; con `fin`, se termina ahí (ej.: salir hacia el destino).
 * @param {Array<{lat:number,lng:number}>} puntos
 * @returns {number[]} índices de `puntos` en el orden a recorrer.
 */
const ordenarParadas = (puntos, { inicio, fin } = {}) => {
  const n = puntos.length;
  if (n <= 1) return puntos.map((_, i) => i);

  // 1. Primera parada: la más cercana al inicio o, sin inicio, la más lejana del fin.
  const pendientes = new Set(puntos.map((_, i) => i));
  let actual;
  if (inicio) {
    actual = [...pendientes].reduce((m, i) => (distanciaKm(inicio, puntos[i]) < distanciaKm(inicio, puntos[m]) ? i : m));
  } else if (fin) {
    actual = [...pendientes].reduce((m, i) => (distanciaKm(fin, puntos[i]) > distanciaKm(fin, puntos[m]) ? i : m));
  } else {
    actual = 0;
  }
  const orden = [actual];
  pendientes.delete(actual);

  // 2. Vecino más cercano.
  while (pendientes.size) {
    const desde = puntos[actual];
    actual = [...pendientes].reduce((m, i) => (distanciaKm(desde, puntos[i]) < distanciaKm(desde, puntos[m]) ? i : m));
    orden.push(actual);
    pendientes.delete(actual);
  }

  // 3. 2-opt: invertir tramos mientras acorte el recorrido.
  let mejor = largo(puntos, orden, { inicio, fin });
  let mejoro = true;
  while (mejoro) {
    mejoro = false;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const candidato = [...orden.slice(0, i), ...orden.slice(i, j + 1).reverse(), ...orden.slice(j + 1)];
        const l = largo(puntos, candidato, { inicio, fin });
        if (l + 1e-9 < mejor) {
          orden.splice(0, n, ...candidato);
          mejor = l;
          mejoro = true;
        }
      }
    }
  }
  return orden;
};

/**
 * Enlaces de Google Maps para navegar la secuencia de puntos (sin clave).
 * Google acepta pocos puntos intermedios por enlace: se parte en tramos
 * que empiezan donde terminó el anterior.
 */
const enlacesGoogleMaps = (puntos, maxPorEnlace = 10) => {
  if (puntos.length < 2) return [];
  const enlaces = [];
  for (let i = 0; i < puntos.length - 1; i += maxPorEnlace - 1) {
    const tramo = puntos.slice(i, i + maxPorEnlace);
    if (tramo.length < 2) break;
    const coord = (p) => `${p.lat},${p.lng}`;
    const params = new URLSearchParams({
      api: "1",
      origin: coord(tramo[0]),
      destination: coord(tramo[tramo.length - 1]),
      travelmode: "driving",
    });
    if (tramo.length > 2) params.set("waypoints", tramo.slice(1, -1).map(coord).join("|"));
    enlaces.push(`https://www.google.com/maps/dir/?${params}`);
  }
  return enlaces;
};

module.exports = { distanciaKm, ordenarParadas, enlacesGoogleMaps, largo };
