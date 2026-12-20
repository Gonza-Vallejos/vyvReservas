import { apiClient, datos, TODO } from "./apiClient";

/** Crea una reserva. Un cliente siempre reserva a su nombre (el backend ignora usuarios_id). */
export const crearReserva = async (reservaData: any) => datos(await apiClient.post("/reservas", reservaData));

/** Reservas visibles para el usuario de la sesión (cliente: las propias). */
export const obtenerReservas = async (_usuarioId?: number): Promise<any[]> => {
  const result = datos(await apiClient.get("/reservas", TODO));
  return Array.isArray(result) ? result : [];
};

/** Actualiza los datos de un PASAJERO (nombre, apellido, dni, ubicacionOrigen, ubicacionDestino). */
export const actualizarReserva = async (pasajeroId: number, pasajeroData: any) =>
  datos(await apiClient.put(`/pasajeros/${pasajeroId}`, pasajeroData));

export const obtenerPasajeroPorId = async (pasajeroId: number) => datos(await apiClient.get(`/pasajeros/${pasajeroId}`));

/** Pasajeros activos del viaje; cada uno trae `pagado`. */
export const listarPasajeroPorViaje = async (viajeId: number): Promise<any[]> =>
  datos(await apiClient.get(`/viajes/${viajeId}/pasajeros`)) || [];

export const obtenerReservasPorEmpresa = async (empresaId: number): Promise<any[]> => {
  const result = datos(await apiClient.get(`/empresas/${empresaId}/reservas`, TODO));
  return Array.isArray(result) ? result : [];
};

/** Reservas del viaje con Usuario, Pasajeros y `pagado`. */
export const listarReservasPorViaje = async (viajeId: number): Promise<any[]> =>
  datos(await apiClient.get(`/viajes/${viajeId}/reservas`)) || [];

/** Cancela la reserva (libera los asientos). */
export const eliminarReserva = async (id: number) => datos(await apiClient.delete(`/reservas/${id}`));

/** [{ reservaId, fechaReserva, usuarios_id, pasajeros, pagado, medioPago, cobradoPor }] */
export const listarReservasYPasajerosPorViaje = async (viajeId: number) =>
  (await listarReservasPorViaje(viajeId)).map((r: any) => ({
    reservaId: r.id,
    fechaReserva: r.fechaReserva,
    usuarios_id: r.usuarios_id,
    pasajeros: r.Pasajeros || [],
    pagado: r.pagado,
    medioPago: r.medioPago ?? null,
    cobradoPor: r.cobradoPor ?? null,
  }));

/** Quita un pasajero de su reserva (libera el asiento). */
export const eliminarPasajero = async (pasajeroId: number) => datos(await apiClient.delete(`/pasajeros/${pasajeroId}`));
