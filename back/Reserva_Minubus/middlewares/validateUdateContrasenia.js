const { body, validationResult } = require("express-validator");
const { passwordRule } = require("../validators/password");

const validarActualizarContrasenia = [
  body("contraseniaActual")
    .isString().withMessage("La contraseña actual es requerida.")
    .notEmpty().withMessage("La contraseña actual es requerida."),
  passwordRule("nuevaContrasenia"),
  (req, res, next) => {
    const error = validationResult(req);
    if (!error.isEmpty()) {
      return res.status(400).json({ errors: error.array() });
    }
    next();
  },
];

module.exports = validarActualizarContrasenia;
