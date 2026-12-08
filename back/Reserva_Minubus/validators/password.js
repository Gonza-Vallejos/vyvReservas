const { body } = require("express-validator");

/**
 * Política de contraseñas única para toda la API.
 * @param {string} field nombre del campo en el body
 * @param {{ optional?: boolean }} opts
 */
const passwordRule = (field, { optional = false } = {}) => {
  let chain = body(field);
  chain = optional
    ? chain.optional()
    : chain.exists({ values: "falsy" }).withMessage("La contraseña es requerida.");
  return chain
    .isString().withMessage("La contraseña debe ser texto.")
    .bail()
    .isLength({ min: 8, max: 64 }).withMessage("La contraseña debe tener entre 8 y 64 caracteres.")
    .matches(/[A-Z]/).withMessage("La contraseña debe contener al menos una letra mayúscula.")
    .matches(/[a-z]/).withMessage("La contraseña debe contener al menos una letra minúscula.")
    .matches(/[0-9]/).withMessage("La contraseña debe contener al menos un número.")
    .matches(/[^A-Za-z0-9]/).withMessage("La contraseña debe contener al menos un carácter especial.");
};

module.exports = { passwordRule };
