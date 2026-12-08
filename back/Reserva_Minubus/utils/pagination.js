/**
 * Paginación de listados.
 *
 * Los listados de la API SIEMPRE se paginan: ?page=1&limit=20 (máximo 100).
 * Los servicios aceptan `pagination = null` para usos internos sin paginar.
 *
 * Respuesta paginada: { success, message, data: [...], meta: { page, limit, total, totalPages } }
 * `data` sigue siendo un array, por lo que un cliente que ignore `meta` no se rompe.
 */
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const parsePagination = (req) => {
  const { page, limit } = req.query || {};
  const p = Math.max(1, parseInt(page, 10) || 1);
  const l = Math.min(MAX_LIMIT, Math.max(1, parseInt(limit, 10) || DEFAULT_LIMIT));
  return { page: p, limit: l, offset: (p - 1) * l };
};

/**
 * findAll o findAndCountAll según haya paginación.
 * @returns {Promise<Array|{rows: Array, count: number}>}
 */
const findMaybePaginated = (Model, options, pagination) => {
  if (!pagination) return Model.findAll(options);
  return Model.findAndCountAll({
    ...options,
    limit: pagination.limit,
    offset: pagination.offset,
    distinct: true, // count correcto con includes hasMany
  });
};

/** Aplica `fn` a cada fila conservando la forma (array o {rows,count}). */
const mapResult = (result, fn) =>
  Array.isArray(result) ? result.map(fn) : { rows: result.rows.map(fn), count: result.count };

const buildMeta = (pagination, total) => ({
  page: pagination.page,
  limit: pagination.limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / pagination.limit)),
});

module.exports = { parsePagination, findMaybePaginated, mapResult, buildMeta, DEFAULT_LIMIT, MAX_LIMIT };
