import { apiClient, datos, TODO } from "./apiClient";

export const obtenerTransportePorEmpresa = async (empresaId: number): Promise<any[]> =>
  datos(await apiClient.get(`/empresas/${empresaId}/transportes`, TODO)) || [];

export const eliminarTransporte = async (id: number) => (await apiClient.delete(`/transportes/${id}`)).data;

/** La empresa se toma de la sesión (personal de empresa). */
export const crearTransporte = async (transporteData: any) => (await apiClient.post("/transportes", transporteData)).data;

/** 409 CAPACITY_BELOW_OCCUPIED si la nueva capacidad queda por debajo de los asientos vendidos. */
export const editarTransporte = async (id: number, transporteData: any) =>
  (await apiClient.put(`/transportes/${id}`, transporteData)).data;

export const obtenerTransporteId = async (id: number) => datos(await apiClient.get(`/transportes/${id}`));

export const obtenerViajesPorTransporte = async (id: number): Promise<any[]> =>
  datos(await apiClient.get(`/transportes/${id}/viajes`)) || [];

/** { sinReservas: boolean } — si tiene reservas en viajes futuros. */
export const verificarTransporteSinReservas = async (id: number | string) =>
  datos<{ sinReservas: boolean }>(await apiClient.get(`/transportes/${id}/estado`));
