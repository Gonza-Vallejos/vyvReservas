import { apiClient } from "./apiClient";

/**
 * Inicia el pago de la reserva en Mercado Pago. Devuelve { success, data: { initPoint, ... } }.
 * 409 con code PAGO_YA_APROBADO si la reserva ya está paga. Sirve también para reintentar.
 */
export const crearPreferencia = async (reservaId: number | string) =>
  (await apiClient.post(`/reservas/${reservaId}/pagos`)).data;

export const obtenerEstadoPago = async (reservaId: number | string) =>
  (await apiClient.get(`/reservas/${reservaId}/estado-pago`)).data;

export const reintentarPago = crearPreferencia;
