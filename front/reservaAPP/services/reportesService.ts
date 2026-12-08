import { apiClient, datos } from "./apiClient";

/**
 * Reportes de la empresa (API v1: /empresas/:id/reportes/...).
 * Los montos salen de los PAGOS APROBADOS. Cada función adapta la respuesta
 * a la forma que usan las pantallas de app/pantallas/reportes.
 */
const reporte = async (empresaId: number, nombre: string) =>
  datos<any>(await apiClient.get(`/empresas/${empresaId}/reportes/${nombre}`));

const conTransporte = (viaje: any) => ({
  ...viaje,
  MedioTransporte: viaje.MedioTransporte,
  medioTransporte: viaje.MedioTransporte,
});

/** { viaje, cantidadPasajeros, pasajeros } */
export const obtenerPasajerosPorViaje = async (viajeId: number) => {
  const [viaje, pasajeros] = await Promise.all([
    apiClient.get(`/viajes/${viajeId}`).then(datos),
    apiClient.get(`/viajes/${viajeId}/pasajeros`).then(datos),
  ]);
  const lista = Array.isArray(pasajeros) ? pasajeros : [];
  return { viaje, cantidadPasajeros: lista.length, pasajeros: lista };
};

/** { viajes: [{ ...viaje, cantidadReservas, cantidadPasajeros }], totalReservas } */
export const obtenerViajesMasReservadosPorEmpresa = async (empresaId: number) => {
  const viajes = ((await reporte(empresaId, "viajes-mas-reservados")) || []).map(conTransporte);
  const totalReservas = viajes.reduce((n: number, v: any) => n + v.cantidadReservas, 0);
  return { viajes, totalReservas };
};

/** [{ id, nombre, patente, viajes: [{ ...viaje, origen, destino }] }] */
export const obtenerViajesPorTransporteDeEmpresa = async (empresaId: number) =>
  ((await reporte(empresaId, "viajes-por-transporte")) || []).map((t: any) => ({
    ...t,
    viajes: (t.Viajes || []).map((v: any) => ({ ...v, origen: v.origenLocalidad, destino: v.destinoLocalidad })),
  }));

/** { cantidad, pasajeros: [{ ...pasajero, reserva: { origenLocalidad, destinoLocalidad, fechaViaje, horarioSalida } }] } */
export const obtenerPasajerosPorEmpresa = async (empresaId: number) => {
  const pasajeros = ((await reporte(empresaId, "pasajeros")) || []).map((p: any) => ({
    ...p,
    reserva: p.Reserva?.Viaje ? { id: p.Reserva.id, ...p.Reserva.Viaje } : null,
  }));
  return { cantidad: pasajeros.length, pasajeros };
};

/** [{ usuarios_id, Usuario, cantidadReservas, totalGastado }] (reservas pagadas) */
const clientes = async (empresaId: number) =>
  ((await reporte(empresaId, "top-clientes")) || []).map((c: any) => ({
    usuarios_id: c.usuario.id,
    Usuario: c.usuario,
    cantidadReservas: c.cantidadReservas,
    totalGastado: c.totalGastado,
  }));

export const obtenerClientesConMasReservasPorEmpresa = clientes;
export const obtenerClientesConVentasConfirmadasPorEmpresa = clientes;

/** Por viaje: [{ viaje (con medioTransporte), cantidadPagos, totalRecaudado, totalGanancia }] */
const gananciasPorViaje = async (empresaId: number) =>
  ((await reporte(empresaId, "ganancia-por-viaje")) || []).map((r: any) => ({ ...r, viaje: conTransporte(r.viaje) }));

/** { totalGanancia, totalRecaudado, totalComision, cantidadPagos, viajes: [{ ...viaje, MedioTransporte, cantidadPagos, totalRecaudado, totalGanancia }] } */
export const obtenerGananciaTotalPorEmpresa = async (empresaId: number) => {
  const [totales, porViaje] = await Promise.all([reporte(empresaId, "ganancia-total"), gananciasPorViaje(empresaId)]);
  return {
    ...totales,
    viajes: porViaje.map((r: any) => ({
      ...r.viaje,
      cantidadPagos: r.cantidadPagos,
      totalRecaudado: r.totalRecaudado,
      totalGanancia: r.totalGanancia,
    })),
  };
};

/** { resultados: [{ viaje, cantidadPagos, totalRecaudado, totalGanancia }] } */
export const obtenerGananciasPorViajePorEmpresa = async (empresaId: number) => ({
  resultados: await gananciasPorViaje(empresaId),
});

/** Reservas de viajes ya realizados sin pago: [{ id, Usuario, Viaje, Pasajeros }] */
export const obtenerUsuariosConReservasSinVenta = async (empresaId: number) =>
  (await reporte(empresaId, "reservas-sin-pago")) || [];
