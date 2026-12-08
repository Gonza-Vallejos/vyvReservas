/**
 * Standard API response handler
 * Ensures consistent response format across all endpoints
 */
const { normalize, normalizeResponse } = require('./responseNormalizer');

const sendSuccess = (res, data, message = 'Operación exitosa', status = 200) => {
  return res.status(status).json(normalizeResponse(data, message));
};

/**
 * Errores de base de datos conocidos → respuesta de cliente con el código correcto.
 */
const mapDatabaseError = (error) => {
  switch (error?.name) {
    case 'SequelizeUniqueConstraintError': {
      const campo = error.errors?.[0]?.path;
      return {
        status: 409,
        message: campo ? `Ya existe un registro con ese valor de '${campo}'.` : 'Ya existe un registro con esos datos.',
        code: 'DUPLICATE',
      };
    }
    case 'SequelizeValidationError':
      return { status: 400, message: error.errors?.[0]?.message || 'Datos inválidos', code: 'VALIDATION_ERROR' };
    case 'SequelizeForeignKeyConstraintError':
      return { status: 409, message: 'El registro está relacionado con datos inexistentes o en uso.', code: 'FOREIGN_KEY' };
    case 'SequelizeDatabaseError':
      // p. ej. "invalid input syntax for type integer": dato con tipo incorrecto
      if (/invalid input syntax|out of range/i.test(error.message)) {
        return { status: 400, message: 'Algún dato enviado tiene un formato inválido.', code: 'VALIDATION_ERROR' };
      }
      return null;
    default:
      return null;
  }
};

const sendError = (res, message = 'Error interno del servidor', status = 500, error = null) => {
  const request = res.req;

  const dbError = status >= 500 || status === 400 ? mapDatabaseError(error) : null;
  if (dbError) {
    status = dbError.status;
    message = dbError.message;
    error = { name: error.name, message: error.message, code: dbError.code };
  }

  if (status >= 400) {
    const entry = {
      requestId: request?.requestId,
      method: request?.method,
      path: request?.originalUrl,
      status,
      message,
      userId: request?.usuario?.id,
      errorName: error?.name,
      errorMessage: error?.message,
    };

    if (status >= 500) {
      console.error(JSON.stringify({ timestamp: new Date().toISOString(), level: 'error', event: 'api_error', ...entry }));
    } else {
      console.warn(JSON.stringify({ timestamp: new Date().toISOString(), level: 'warn', event: 'api_error', ...entry }));
    }
  }

  // Handle AppError instances
  if (error && error.toJSON) {
    return res.status(status).json(error.toJSON());
  }

  return res.status(status).json({
    success: false,
    message,
    code: error?.code && typeof error.code === 'string' && !/^\d/.test(error.code)
      ? error.code
      : (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'),
  });
};

/**
 * Respuesta de listado: array simple o paginado ({ rows, count } + meta).
 */
const sendList = (res, result, pagination, message = 'Operación exitosa') => {
  if (Array.isArray(result) || !pagination) return sendSuccess(res, result, message);
  const { buildMeta } = require('./pagination');
  return res.status(200).json({
    ...normalizeResponse(result.rows, message),
    meta: buildMeta(pagination, result.count),
  });
};

module.exports = {
  sendSuccess,
  sendList,
  sendError,
};
