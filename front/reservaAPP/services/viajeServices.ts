import { apiClient, datos, TODO } from "./apiClient";

const lista = (result: any): any[] => (Array.isArray(result) ? result : []);

/** Búsqueda pública de viajes con lugar. */
export const listarViajes = async (origen?: string, destino?: string, fecha?: string) => {
  const params: Record<string, string | number> = { limit: 100 };
  if (origen && origen.trim()) params.origen = origen.trim();
  if (destino && destino.trim()) params.destino = destino.trim();
  if (fecha && fecha.trim()) params.fecha = fecha.trim();
  return lista(datos(await apiClient.get("/viajes/disponibles", { params })));
};

export const obtenerViajesId = async (id: number) => datos(await apiClient.get(`/viajes/${id}`));

export const obtenerPasajerosPorViaje = async (id: number) => lista(datos(await apiClient.get(`/viajes/${id}/pasajeros`)));

export const obtenerLocalidades = async () => lista(datos(await apiClient.get("/ubicaciones/localidades")));
export const obtenerProvincias = async () => lista(datos(await apiClient.get("/ubicaciones/provincias")));
export const obtenerLocalidadesId = async (id: number) => datos(await apiClient.get(`/ubicaciones/localidades/${id}`));
export const obtenerProvinciasId = async (id: number) => datos(await apiClient.get(`/ubicaciones/provincias/${id}`));

/** Viajes asignados al chofer (id de usuario). */
export const obtenerViajesPorChofer = async (usuarioId: number) => lista(datos(await apiClient.get(`/usuarios/${usuarioId}/viajes`)));

export const obtenerViajesPorEmpresa = async (empresaId: number) =>
  lista(datos(await apiClient.get(`/empresas/${empresaId}/viajes`, TODO)));

export const crearViaje = async (viajeData: any) => datos(await apiClient.post("/viajes", viajeData));
export const eliminarViaje = async (id: number | string) => datos(await apiClient.delete(`/viajes/${id}`));
export const actualizarViaje = async (id: number, viajeData: any) => datos(await apiClient.put(`/viajes/${id}`, viajeData));

/** ¿El viaje tiene reservas activas? */
export const existeReservaViaje = async (id: number): Promise<boolean> =>
  lista(datos(await apiClient.get(`/viajes/${id}/reservas`))).length > 0;

/** Mapa de asientos: { mapaAsientos, ... } (los datos de pasajeros solo llegan al personal de la empresa). */
export const obtenerAsientosOcupados = async (id: number) => datos(await apiClient.get(`/viajes/${id}/asientos`));

/** Recorrido del viaje: orden de subidas y bajadas, trazado y enlaces de Google Maps. */
export const obtenerRecorrido = async (id: number | string) => datos(await apiClient.get(`/viajes/${id}/recorrido`));
