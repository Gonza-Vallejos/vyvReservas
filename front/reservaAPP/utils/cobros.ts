/** "Cobró Juan Pérez", "Pagada online" o null (sin pagar o cobro anterior a este dato). */
export const textoCobro = (r: { pagado?: boolean; medioPago?: string | null; cobradoPor?: { nombre?: string } | null }) => {
  if (!r?.pagado) return null;
  if (r.medioPago === "online") return "Pagada online";
  if (r.cobradoPor?.nombre) return `Cobró ${r.cobradoPor.nombre}`;
  return r.medioPago === "mostrador" ? "Cobrada en mostrador" : null;
};
