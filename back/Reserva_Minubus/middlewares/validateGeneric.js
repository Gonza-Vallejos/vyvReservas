/**
 * Fábrica genérica: ejecuta reglas de express-validator y responde con el
 * formato único de errores (ver ./validate.js).
 */
const { handleValidation } = require('./validate');

const validate = (validations) => [...validations, handleValidation];

module.exports = { validate };
