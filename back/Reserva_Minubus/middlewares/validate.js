/**
 * Formato único para errores de validación de toda la API.
 *
 * {
 *   success: false,
 *   message: "<primer error, listo para mostrar>",
 *   code: "VALIDATION_ERROR",
 *   errors: [{ field, msg, location }]
 * }
 *
 * `path`/`msg` se mantienen porque los front ya los leen; `errores` es un alias
 * temporal para las pantallas que todavía leen ese nombre (deprecado).
 */
const { validationResult } = require("express-validator");

const formatErrors = (result) =>
  result.array({ onlyFirstError: true }).map((e) => ({
    field: e.path,
    path: e.path,
    msg: e.msg,
    location: e.location,
  }));

const sendValidationError = (res, errors, status = 400) =>
  res.status(status).json({
    success: false,
    message: errors[0]?.msg || "Error de validación",
    code: "VALIDATION_ERROR",
    errors,
    errores: errors,
  });

/** Último eslabón de una cadena de express-validator. */
const handleValidation = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  return sendValidationError(res, formatErrors(result));
};

/**
 * Valida parámetros de ruta numéricos (ids) para todo un router:
 * un id no numérico responde 400 en vez de llegar a la base de datos.
 */
const validateIdParams = (router, names) => {
  for (const name of names) {
    router.param(name, (req, res, next, value) => {
      if (/^[1-9]\d{0,9}$/.test(String(value))) return next();
      return sendValidationError(res, [
        { field: name, path: name, msg: `El parámetro '${name}' debe ser un número entero positivo.`, location: "params" },
      ]);
    });
  }
};

module.exports = { handleValidation, sendValidationError, validateIdParams };
