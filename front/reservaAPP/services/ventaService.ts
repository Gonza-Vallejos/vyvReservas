import { apiClient, datos } from "./apiClient";

/** Registra la venta (cobro en mostrador) de una reserva. */
export const crearVenta = async (ventaData: any) => (await apiClient.post("/ventas", ventaData)).data;

/** Comprobante de pago de una reserva pagada (online o en mostrador). 404 si todavía no está pagada. */
export interface Comprobante {
  reservaId: number;
  medioPago: "online" | "mostrador";
  formaPago: string;
  fechaPago: string;
  operacion: string | null;
  precio: number;
  subTotal: number;
  descuento: number;
  total: number;
  viaje: { origenLocalidad: string; destinoLocalidad: string; fechaViaje: string; horarioSalida: string };
  empresa: { nombre: string; cuit?: string; direccion?: string; telefono?: string; email?: string } | null;
  cliente: { nombre: string; email?: string } | null;
  pasajeros: {
    nombre: string;
    apellido: string;
    dni: number | string;
    numeroAsiento?: number | null;
    ubicacionOrigen?: string;
    ubicacionDestino?: string;
  }[];
}

export const obtenerComprobante = async (reservaId: number): Promise<Comprobante> =>
  datos(await apiClient.get(`/reservas/${reservaId}/comprobante`));
