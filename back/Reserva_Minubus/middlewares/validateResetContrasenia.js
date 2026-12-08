const { param } = require("express-validator");
const { handleValidation } = require("./validate");
const { passwordRule } = require("../validators/password");

const validarResetContrasenia = [
  param("token").isHexadecimal().isLength({ min: 64, max: 64 }).withMessage("Token inválido."),
  passwordRule("nuevaContrasenia"),
  handleValidation,
];

module.exports = validarResetContrasenia;
