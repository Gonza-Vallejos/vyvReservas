/**
 * Cobros: une en un solo listado los pagos online (tabla Pagos, Mercado Pago)
 * y los cobros en mostrador (Ventas + DetalleVenta). No hace falta una tabla
 * de recibos aparte: cada fila de Pagos o de Ventas ya es un comprobante.
 *
 * Las fechas se filtran por día en horario de Argentina.
 */
const { sequelize } = require("../models");
const { QueryTypes } = require("sequelize");

const ZONA = "America/Argentina/Buenos_Aires";
const ESTADOS = ["aprobado", "pendiente", "rechazado", "cancelado"];
const TIPOS = ["mercadopago", "mostrador"];

// Todos los movimientos con su empresa y viaje. Ventas guarda fecha y hora en UTC.
const MOVIMIENTOS = `
  SELECT 'mercadopago' AS tipo, p.id, p.reserva_id, p."fechaCreacion" AS fecha, p.estado,
         p.monto, p.monto_comision AS comision, p.monto_empresa AS neto,
         p.porcentaje_comision, NULL::varchar AS forma_pago, p.mp_payment_id,
         COALESCE(p.empresa_id, mt.empresa_id) AS empresa_id, NULL::int AS registrado_por
    FROM "Pagos" p
    JOIN "Reservas" r ON r.id = p.reserva_id
    LEFT JOIN "Viajes" v ON v.id = r.viajes_id
    LEFT JOIN "MedioTransporte" mt ON mt.id = v."medioTransporte_id"
   WHERE p.eliminado = 'no'
  UNION ALL
  SELECT 'mostrador', ve.id, ve.reserva_id, ((ve.fecha + ve.hora) AT TIME ZONE 'UTC'), 'aprobado',
         dv.total, 0, dv.total, 0, dv.forma_pago, NULL, mt.empresa_id, ve.usuario_id
    FROM "Ventas" ve
    JOIN (SELECT ventas_id, SUM("precioFinal") AS total, MIN("formaPago") AS forma_pago
            FROM "DetalleVenta" WHERE eliminado = 'no' GROUP BY ventas_id) dv ON dv.ventas_id = ve.id
    JOIN "Reservas" r ON r.id = ve.reserva_id
    LEFT JOIN "Viajes" v ON v.id = r.viajes_id
    LEFT JOIN "MedioTransporte" mt ON mt.id = v."medioTransporte_id"
   WHERE ve.eliminado = 'no'
`;

const filtros = ({ desde, hasta, estado, tipo, empresaId, registradoPor }) => {
  const where = [];
  const params = { zona: ZONA };
  if (desde) { where.push(`(m.fecha AT TIME ZONE :zona)::date >= :desde`); params.desde = desde; }
  if (hasta) { where.push(`(m.fecha AT TIME ZONE :zona)::date <= :hasta`); params.hasta = hasta; }
  if (estado) { where.push(`m.estado = :estado`); params.estado = estado; }
  if (tipo) { where.push(`m.tipo = :tipo`); params.tipo = tipo; }
  if (empresaId) { where.push(`m.empresa_id = :empresaId`); params.empresaId = empresaId; }
  if (registradoPor) { where.push(`m.registrado_por = :registradoPor`); params.registradoPor = registradoPor; }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
};

const num = (v) => Math.round((Number(v) || 0) * 100) / 100;

const PERFIL_NOMBRE = { 1: "administrador", 3: "mostrador", 4: "chofer", 5: "empresa" };

class CobrosService {
  /**
   * @param {{desde?, hasta?, estado?, tipo?, empresaId?}} filtro
   * @param {{limit, offset}} pagination
   * @returns {{rows, count, resumen, porDia}}
   */
  async listar(filtro = {}, pagination = { limit: 20, offset: 0 }) {
    const { sql, params } = filtros(filtro);
    const base = `WITH m AS (${MOVIMIENTOS}) `;

    const filas = await sequelize.query(
      `${base}
       SELECT m.*, (m.fecha AT TIME ZONE :zona)::date AS dia,
              e.nombre AS empresa_nombre,
              v.id AS viaje_id, v."origenLocalidad", v."destinoLocalidad", v."fechaViaje", v."horarioSalida",
              u.id AS usuario_id, u.nombre AS usuario_nombre, u.apellido AS usuario_apellido, u.email AS usuario_email,
              rp.nombre AS rp_nombre, rp.apellido AS rp_apellido, rp.perfil_id AS rp_perfil,
              (SELECT COUNT(*) FROM pasajeros pa WHERE pa.reserva_id = r.id AND pa.eliminado = 'no')::int AS pasajeros,
              (EXISTS (SELECT 1 FROM "Pagos" p2 WHERE p2.reserva_id = r.id AND p2.estado = 'aprobado' AND p2.eliminado = 'no')
                OR EXISTS (SELECT 1 FROM "Ventas" v2 WHERE v2.reserva_id = r.id AND v2.eliminado = 'no')) AS reserva_pagada
         FROM m
         JOIN "Reservas" r ON r.id = m.reserva_id
         LEFT JOIN "Viajes" v ON v.id = r.viajes_id
         LEFT JOIN "Usuarios" u ON u.id = r.usuarios_id
         LEFT JOIN "Usuarios" rp ON rp.id = m.registrado_por
         LEFT JOIN "Empresa" e ON e.id = m.empresa_id
         ${sql}
        ORDER BY m.fecha DESC, m.id DESC
        LIMIT :limit OFFSET :offset`,
      { type: QueryTypes.SELECT, replacements: { ...params, limit: pagination.limit, offset: pagination.offset } }
    );

    const grupos = await sequelize.query(
      `${base}
       SELECT m.tipo, m.estado, COUNT(*)::int AS cantidad, SUM(m.monto) AS monto, SUM(m.comision) AS comision, SUM(m.neto) AS neto
         FROM m ${sql} GROUP BY m.tipo, m.estado`,
      { type: QueryTypes.SELECT, replacements: params }
    );

    const porDia = await sequelize.query(
      `${base}
       SELECT (m.fecha AT TIME ZONE :zona)::date AS dia, COUNT(*)::int AS cantidad, SUM(m.monto) AS monto
         FROM m ${sql ? `${sql} AND` : "WHERE"} m.estado = 'aprobado'
        GROUP BY 1 ORDER BY 1`,
      { type: QueryTypes.SELECT, replacements: params }
    );

    // Caja por persona: cobros de mostrador aprobados, agrupados por quién los registró.
    const porCobrador = await sequelize.query(
      `${base}
       SELECT m.registrado_por AS id, rp.nombre, rp.apellido, rp.perfil_id,
              COUNT(*)::int AS cantidad, SUM(m.monto) AS cobrado
         FROM m LEFT JOIN "Usuarios" rp ON rp.id = m.registrado_por
         ${sql ? `${sql} AND` : "WHERE"} m.tipo = 'mostrador' AND m.estado = 'aprobado'
        GROUP BY 1, 2, 3, 4 ORDER BY cobrado DESC`,
      { type: QueryTypes.SELECT, replacements: params }
    );

    const resumen = {
      cantidad: 0,
      cobrado: 0,
      comision: 0,
      netoEmpresas: 0,
      porEstado: Object.fromEntries(ESTADOS.map((e) => [e, { cantidad: 0, monto: 0 }])),
      porTipo: Object.fromEntries(TIPOS.map((t) => [t, { cantidad: 0, cobrado: 0 }])),
    };
    for (const g of grupos) {
      resumen.cantidad += g.cantidad;
      const est = (resumen.porEstado[g.estado] ||= { cantidad: 0, monto: 0 });
      est.cantidad += g.cantidad;
      est.monto = num(est.monto + num(g.monto));
      if (g.estado === "aprobado") {
        resumen.cobrado = num(resumen.cobrado + num(g.monto));
        resumen.comision = num(resumen.comision + num(g.comision));
        resumen.netoEmpresas = num(resumen.netoEmpresas + num(g.neto));
        resumen.porTipo[g.tipo].cantidad += g.cantidad;
        resumen.porTipo[g.tipo].cobrado = num(resumen.porTipo[g.tipo].cobrado + num(g.monto));
      }
    }

    return {
      rows: filas.map((f) => ({
        tipo: f.tipo,
        id: f.id,
        comprobante: `${f.tipo === "mostrador" ? "MOS" : "MP"}-${f.id}`,
        fecha: f.fecha,
        dia: f.dia,
        estado: f.estado,
        monto: num(f.monto),
        comision: num(f.comision),
        neto: num(f.neto),
        porcentajeComision: num(f.porcentaje_comision),
        formaPago: f.forma_pago || (f.tipo === "mercadopago" ? "Mercado Pago" : null),
        mpPaymentId: f.mp_payment_id,
        reservaId: f.reserva_id,
        reservaPagada: Boolean(f.reserva_pagada),
        pasajeros: f.pasajeros,
        empresa: f.empresa_id ? { id: f.empresa_id, nombre: f.empresa_nombre } : null,
        viaje: f.viaje_id ? {
          id: f.viaje_id, origenLocalidad: f.origenLocalidad, destinoLocalidad: f.destinoLocalidad,
          fechaViaje: f.fechaViaje, horarioSalida: f.horarioSalida,
        } : null,
        cliente: f.usuario_id ? { id: f.usuario_id, nombre: f.usuario_nombre, apellido: f.usuario_apellido, email: f.usuario_email } : null,
        registradoPor: f.registrado_por
          ? { id: f.registrado_por, nombre: f.rp_nombre, apellido: f.rp_apellido, perfil: PERFIL_NOMBRE[f.rp_perfil] || null }
          : null,
      })),
      count: resumen.cantidad,
      resumen,
      porDia: porDia.map((d) => ({ dia: d.dia, cantidad: d.cantidad, monto: num(d.monto) })),
      // id null = cobros registrados antes de guardar quién cobraba.
      porCobrador: porCobrador.map((c) => ({
        id: c.id,
        nombre: c.id ? [c.nombre, c.apellido].filter(Boolean).join(" ") : null,
        perfil: c.id ? PERFIL_NOMBRE[c.perfil_id] || null : null,
        cantidad: c.cantidad,
        cobrado: num(c.cobrado),
      })),
    };
  }
}

module.exports = new CobrosService();
module.exports.ESTADOS = ESTADOS;
module.exports.TIPOS = TIPOS;
