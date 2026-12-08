const { param, validationResult } = require("express-validator");
const { passwordRule } = require("../validators/password");

const validarResetContrasenia = [
  param("token").isHexadecimal().isLength({ min: 64, max: 64 }).withMessage("Token inválido."),
  passwordRule("nuevaContrasenia"),
  (req, res, next) => {
    const error = validationResult(req);
    if (!error.isEmpty()) {
      return res.status(400).json({ errors: error.array() });
    }
    next();
  },
];

module.exports = validarResetContrasenia;
