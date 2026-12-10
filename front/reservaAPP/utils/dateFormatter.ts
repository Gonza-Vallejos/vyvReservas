/**
 * Utilidades centralizadas para formatear fechas y horas.
 */

export const formatDate = (fechaISO: string | number | Date | null | undefined): string => {
  if (fechaISO === null || fechaISO === undefined || fechaISO === "") return "-";
  // "YYYY-MM-DD" (fecha sin hora) se interpreta como fecha local, no UTC.
  const soloFecha = typeof fechaISO === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fechaISO);
  const fecha = fechaISO instanceof Date
    ? fechaISO
    : soloFecha
      ? new Date(Number(fechaISO.slice(0, 4)), Number(fechaISO.slice(5, 7)) - 1, Number(fechaISO.slice(8, 10)))
      : new Date(fechaISO);
  if (isNaN(fecha.getTime())) return "-";
  const day = String(fecha.getDate()).padStart(2, "0");
  const month = String(fecha.getMonth() + 1).padStart(2, "0");
  const year = fecha.getFullYear();
  return `${day}/${month}/${year}`;
};

export const formatTime = (timeString: string | null | undefined): string => {
  if (typeof timeString !== "string") return "-";
  const [hours, minutes] = timeString.split(":");
  return `${hours}:${minutes}`;
};

export const formatCurrency = (
  value: number,
  currency: string = "ARS"
): string => {
  return `${currency} ${value.toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/**
 * Compara una fecha+hora de viaje contra la fecha/hora actual.
 * Útil para clasificar viajes en futuros/pasados.
 */
export const compareTripDateTime = (
  fechaViaje: string,
  horarioSalida: string
): number => {
  const ahora = new Date();
  const fechaViajeDate = new Date(fechaViaje);

  // Normalizar ambas fechas a medianoche local
  const fechaViajeLimpia = new Date(
    fechaViajeDate.getFullYear(),
    fechaViajeDate.getMonth(),
    fechaViajeDate.getDate()
  );
  const fechaActualLimpia = new Date(
    ahora.getFullYear(),
    ahora.getMonth(),
    ahora.getDate()
  );

  if (fechaActualLimpia.getTime() !== fechaViajeLimpia.getTime()) {
    return fechaViajeLimpia.getTime() - fechaActualLimpia.getTime();
  }

  // Misma fecha: comparar por hora
  const [h, m] = horarioSalida.split(":").map(Number);
  const horaViajeMinutos = h * 60 + m;
  const horaActualMinutos = ahora.getHours() * 60 + ahora.getMinutes();
  return horaViajeMinutos - horaActualMinutos;
};

export const isTripFuture = (
  fechaViaje: string,
  horarioSalida: string
): boolean => compareTripDateTime(fechaViaje, horarioSalida) >= 0;
