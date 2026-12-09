import { apiClient, datos } from "./apiClient";

/** Sugerencia de dirección (OpenStreetMap, a través del backend). */
export type Sugerencia = {
  direccion: string;
  detalle: string;
  localidad: string | null;
  lat: number;
  lng: number;
};

/** Sugerencias mientras se escribe. `cerca`: localidad del viaje, para priorizar resultados. */
export const buscarDirecciones = async (q: string, cerca?: string, signal?: AbortSignal): Promise<Sugerencia[]> => {
  const r = datos<Sugerencia[]>(await apiClient.get("/geo/buscar", { params: { q, cerca: cerca || undefined }, signal }));
  return Array.isArray(r) ? r : [];
};

/** Dirección del punto tocado en el mapa. */
export const direccionDePunto = async (lat: number, lng: number): Promise<Sugerencia | null> =>
  datos<Sugerencia>(await apiClient.get("/geo/reverse", { params: { lat, lng } })) || null;

/** Centro de una localidad, para abrir el mapa ahí. */
export const centroDeLocalidad = async (nombre: string): Promise<{ lat: number; lng: number } | null> => {
  try {
    return datos(await apiClient.get("/geo/localidad", { params: { nombre } })) || null;
  } catch {
    return null;
  }
};
