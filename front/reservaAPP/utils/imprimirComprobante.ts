import type { Comprobante } from "@/services/ventaService";
import { formatPrecio } from "./fechas";

/** Escapa texto para meterlo en HTML (nombres y direcciones los escribe el usuario). */
const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** "24/12/2026" a partir de "2026-12-24" o de una fecha ISO. */
export const fechaCorta = (valor?: string | null) => {
  const iso = String(valor ?? "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }
  const f = new Date(iso);
  if (isNaN(f.getTime())) return "-";
  return `${String(f.getDate()).padStart(2, "0")}/${String(f.getMonth() + 1).padStart(2, "0")}/${f.getFullYear()}`;
};

export const horaCorta = (valor?: string | null) => String(valor ?? "").slice(0, 5) || "--:--";

/** HTML del comprobante de pago, para imprimir o guardar como PDF. */
export const generarHTMLComprobante = (c: Comprobante) => {
  const e = c.empresa;
  const filas = c.pasajeros
    .map(
      (p) => `
        <tr>
          <td>${esc(p.nombre)} ${esc(p.apellido)}<br /><span class="sub">DNI ${esc(p.dni)}${p.numeroAsiento ? ` · Asiento ${esc(p.numeroAsiento)}` : ""}</span></td>
          <td>${esc(p.ubicacionOrigen) || "-"}</td>
          <td>${esc(p.ubicacionDestino) || "-"}</td>
          <td class="der">${formatPrecio(c.precio)}</td>
        </tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font-family: Arial, sans-serif; color: #1f2937; margin: 0; padding: 24px; }
      .cabecera { display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid #1f2937; padding-bottom: 16px; }
      .empresa strong { font-size: 18px; }
      .sub { color: #6b7280; font-size: 12px; }
      .der { text-align: right; }
      h2 { font-size: 15px; margin: 24px 0 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
      table { width: 100%; border-collapse: collapse; font-size: 13px; }
      th { background: #1f2937; color: #fff; text-align: left; padding: 8px; }
      td { padding: 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
      .datos td { border: none; padding: 3px 0; }
      .datos td:first-child { color: #6b7280; width: 140px; }
      .totales { margin-top: 16px; text-align: right; font-size: 14px; }
      .totales p { margin: 4px 0; }
      .total { font-size: 18px; font-weight: bold; }
      .pie { margin-top: 32px; text-align: center; color: #9ca3af; font-size: 12px; }
    </style>
  </head>
  <body>
    <div class="cabecera">
      <div class="empresa">
        <strong>${esc(e?.nombre) || "Empresa"}</strong><br />
        ${e?.cuit ? `<span class="sub">CUIT ${esc(e.cuit)}</span><br />` : ""}
        ${e?.direccion ? `<span class="sub">${esc(e.direccion)}</span><br />` : ""}
        ${e?.telefono ? `<span class="sub">Tel. ${esc(e.telefono)}</span><br />` : ""}
        ${e?.email ? `<span class="sub">${esc(e.email)}</span>` : ""}
      </div>
      <div class="der">
        <strong>Comprobante de pago</strong><br />
        <span class="sub">Reserva N° ${esc(c.reservaId)}</span><br />
        <span class="sub">Fecha de pago: ${fechaCorta(c.fechaPago)}</span><br />
        <span class="sub">Forma de pago: ${esc(c.formaPago)}</span>
        ${c.operacion ? `<br /><span class="sub">Operación N° ${esc(c.operacion)}</span>` : ""}
      </div>
    </div>

    <h2>Cliente</h2>
    <table class="datos">
      <tr><td>Nombre</td><td>${esc(c.cliente?.nombre) || "-"}</td></tr>
      <tr><td>Email</td><td>${esc(c.cliente?.email) || "-"}</td></tr>
    </table>

    <h2>Viaje</h2>
    <table class="datos">
      <tr><td>Origen</td><td>${esc(c.viaje.origenLocalidad)}</td></tr>
      <tr><td>Destino</td><td>${esc(c.viaje.destinoLocalidad)}</td></tr>
      <tr><td>Fecha</td><td>${fechaCorta(c.viaje.fechaViaje)}</td></tr>
      <tr><td>Salida</td><td>${horaCorta(c.viaje.horarioSalida)} hs</td></tr>
    </table>

    <h2>Pasajes</h2>
    <table>
      <tr><th>Pasajero</th><th>Sube en</th><th>Baja en</th><th class="der">Precio</th></tr>
      ${filas}
    </table>

    <div class="totales">
      <p>Subtotal: ${formatPrecio(c.subTotal)}</p>
      ${c.descuento ? `<p>Descuento: -${formatPrecio(c.descuento)}</p>` : ""}
      <p class="total">Total pagado: ${formatPrecio(c.total)}</p>
    </div>

    <div class="pie">Comprobante de pago generado automáticamente. No válido como factura.</div>
  </body>
</html>`;
};
