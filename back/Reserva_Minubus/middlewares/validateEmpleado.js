const { body, validationResult } = require("express-validator");
const { Usuario } = require("../models");
const { passwordRule } = require("../validators/password");
const { PROFILES } = require("../constants/permissions");

const unico = (campo, mensaje) => async (value) => {
  const existe = await Usuario.findOne({ where: { [campo]: value }, attributes: ["id"] });
  if (existe) throw new Error(mensaje);
  return true;
};

const validarEmpleado = [
  body("nombre").isString().trim().notEmpty().withMessage("El nombre es requerido.").isLength({ max: 60 }),
  body("apellido").isString().trim().notEmpty().withMessage("El apellido es requerido.").isLength({ max: 60 }),
  body("dni")
    .isInt({ min: 1, max: 99999999 }).withMessage("El DNI debe tener entre 1 y 8 dígitos.")
    .toInt()
    .custom(unico("dni", "El DNI ya está en uso.")),
  body("email")
    .isEmail().withMessage("El formato del correo electrónico no es válido.")
    .normalizeEmail({ gmail_remove_dots: false })
    .custom(unico("email", "El correo electrónico ya está en uso.")),
  body("telefono")
    .optional({ values: "falsy" })
    .isNumeric().withMessage("El teléfono debe contener solo números.")
    .isLength({ min: 10, max: 13 }).withMessage("El teléfono debe tener entre 10 y 13 dígitos.")
    .custom(unico("telefono", "El teléfono ya está en uso.")),
  body("usuario")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .isLength({ min: 4, max: 25 }).withMessage("El usuario debe tener entre 4 y 25 caracteres.")
    .custom(unico("usuario", "El nombre de usuario ya está en uso.")),
  body("perfil_id")
    .toInt()
    .isIn([PROFILES.CHOFER, PROFILES.MOSTRADOR]).withMessage("El perfil del empleado debe ser chofer o mostrador."),
  body("empresa_id").optional({ values: "falsy" }).isInt({ min: 1 }).toInt(),
  passwordRule("contrasenia"),
  (req, res, next) => {
    const error = validationResult(req);
    if (!error.isEmpty()) {
      return res.status(400).json({ errors: error.array() });
    }
    next();
  },
];

module.exports = validarEmpleado;
