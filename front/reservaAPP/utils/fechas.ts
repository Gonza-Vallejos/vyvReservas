/** Utilidades de fechas "solo día" (YYYY-MM-DD) en hora local. */

export const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const hoyISO = () => isoLocal(new Date());

/** Día (YYYY-MM-DD) de un viaje u otro objeto con `fechaViaje`, o de un texto/fecha. */
export const diaDe = (v: any): string => {
  if (!v) return "";
  if (v instanceof Date) return isoLocal(v);
  if (typeof v === "string") return v.slice(0, 10);
  return String(v.fechaViaje ?? "").slice(0, 10);
};

/** Clave para ordenar viajes por fecha y hora. */
export const claveViaje = (v: any) => `${diaDe(v)} ${String(v?.horarioSalida ?? "")}`;

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "Hoy", "Mañana", "Ayer" o "mié 24 dic" (con año si no es el actual). */
export const etiquetaDia = (iso: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "Sin fecha";
  const [y, m, d] = iso.split("-").map(Number);
  const fecha = new Date(y, m - 1, d);
  const hoy = new Date();
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const dif = Math.round((fecha.getTime() - base.getTime()) / 86400000);
  if (dif === 0) return "Hoy";
  if (dif === 1) return "Mañana";
  if (dif === -1) return "Ayer";
  const texto = `${DIAS[fecha.getDay()]} ${d} ${MESES[m - 1]}`;
  return y === hoy.getFullYear() ? texto : `${texto} ${y}`;
};

/** Agrupa una lista por día, manteniendo el orden recibido. */
export function agruparPorDia<T>(items: T[], dia: (t: T) => string): { dia: string; items: T[] }[] {
  const grupos: { dia: string; items: T[] }[] = [];
  for (const it of items) {
    const d = dia(it);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.dia === d) ultimo.items.push(it);
    else grupos.push({ dia: d, items: [it] });
  }
  return grupos;
}

/** "$ 15.000" (sin decimales si son ,00). */
export const formatPrecio = (valor: unknown): string => {
  const n = Number(valor ?? 0);
  if (!isFinite(n)) return "-";
  const decimales = Math.round(n * 100) % 100 === 0 ? 0 : 2;
  return `$ ${n.toLocaleString("es-AR", { minimumFractionDigits: decimales, maximumFractionDigits: decimales })}`;
};

/** Partes de un día "YYYY-MM-DD" para mostrar en un bloque de fecha: { dia: "MIÉ", numero: "24", mes: "DIC" }. */
export const partesDia = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const f = new Date(y, m - 1, d);
  return { dia: DIAS[f.getDay()].toUpperCase(), numero: String(d), mes: MESES[m - 1].toUpperCase() };
};

/** "Hoy", "Mañana", "En 3 días"… para un día futuro; null si ya pasó o falta más de 30 días. */
export const faltan = (iso: string): string | null => {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const hoy = new Date();
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const dif = Math.round((new Date(y, m - 1, d).getTime() - base.getTime()) / 86400000);
  if (dif < 0 || dif > 30) return null;
  if (dif === 0) return "Hoy";
  if (dif === 1) return "Mañana";
  return `En ${dif} días`;
};
