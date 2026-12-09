const { body } = require("express-validator");
const { handleValidation } = require("./validate");
const { Usuario } = require("../models");
const { passwordRule } = require("../validators/password");

// Middleware para validar y sanitizar los datos del usuario
const validarUsuario = [
  body("nombre").isString().withMessage("El nombre es requerido.").bail().trim().notEmpty().withMessage("El nombre es requerido.").isLength({ max: 60 }),
  body("apellido").isString().withMessage("El apellido es requerido.").bail().trim().notEmpty().withMessage("El apellido es requerido.").isLength({ max: 60 }),
  body("dni")
    .isInt({ min: 1, max: 99999999 })
    .withMessage("El DNI debe tener entre 4 y 8 digitos.")
    .notEmpty()
    .withMessage("El DNI es requerido.")
    .custom(async (value) => {
      const existeUsuario = await Usuario.findOne({ where: { dni: value } });
      if (existeUsuario) {
        throw new Error("El dni ya está en uso.");
      }
      return true;
    }),
  body("telefono")
    .notEmpty()
    .withMessage("El teléfono es requerido.")
    .isNumeric()
    .withMessage("El teléfono debe contener solo números.")
    .isLength({ min: 10, max: 13 })
    .withMessage("El teléfono debe tener entre 10 y 13 dígitos.")
    .custom(async (value) => {
      const existeUsuario = await Usuario.findOne({
        where: { telefono: value },
      });
      if (existeUsuario) {
        throw new Error("El teléfono ya está en uso.");
      }
      return true;
    }),

  body("email")
    .isString().withMessage("El correo electrónico es requerido.")
    .bail()
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage("El formato del correo electrónico no es válido.")
    .notEmpty()
    .withMessage("El correo electrónico es requerido.")
    .custom(async (value) => {
      const existeUsuario = await Usuario.findOne({ where: { email: value } });
      if (existeUsuario) {
        throw new Error("El correo electrónico ya está en uso.");
      }
      return true;
    }),
  body("usuario")
    .isString().withMessage("El usuario es requerido.")
    .bail()
    .trim()
    .isLength({ min: 4, max: 25 })
    .withMessage("El usuario debe tener entre 4 y 25 caracteres.")
    .notEmpty()
    .withMessage("El usuario es requerido.")
    .custom(async (value) => {
      const existeUsuario = await Usuario.findOne({
        where: { usuario: value },
      });
      if (existeUsuario) {
        throw new Error("El nombre de usuario ya está en uso.");
      }
      return true;
    }),
  passwordRule("contrasenia"),
  body("aceptaTerminos")
    .custom((v) => v === true || v === "true")
    .withMessage("Tenés que aceptar los términos y condiciones y la política de privacidad."),
  handleValidation,
];

module.exports = validarUsuario;
