const { body } = require("express-validator");
const { handleValidation } = require("./validate");
const { passwordRule } = require("../validators/password");

const validarActualizarContrasenia = [
  body("contraseniaActual")
    .isString().withMessage("La contraseña actual es requerida.")
    .notEmpty().withMessage("La contraseña actual es requerida."),
  passwordRule("nuevaContrasenia"),
  handleValidation,
];

module.exports = validarActualizarContrasenia;
