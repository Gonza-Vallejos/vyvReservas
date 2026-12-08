import { apiClient, datos } from "./apiClient";

/** Registra la venta (cobro en mostrador) de una reserva. */
export const crearVenta = async (ventaData: any) => (await apiClient.post("/ventas", ventaData)).data;

/** Venta de la reserva con su detalle, viaje y transporte (404 si no tiene). */
export const obtenerVentaDetalle = async (reservaId: number) => datos(await apiClient.get(`/reservas/${reservaId}/venta`));
