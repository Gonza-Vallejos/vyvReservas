const { body } = require("express-validator");
const { handleValidation } = require("./validate");
const { Usuario } = require("../models");

const validarActualizarUsuario = [
  // Validar email
  body("email")
    .optional()
    .isEmail()
    .withMessage("El formato del correo electrónico no es válido")
    .custom(async (email, { req }) => {
      const usuario = await Usuario.findOne({ where: { email } });
      if (usuario && usuario.id !== parseInt(req.params.id)) {
        throw new Error(
          "El correo electrónico ya está en uso por otro usuario"
        );
      }
      return true;
    }),

  // Validar teléfono
  body("telefono")
    .notEmpty()
    .withMessage("El teléfono es requerido.")
    .isNumeric()
    .withMessage("El teléfono debe contener solo números.")
    .isLength({ min: 10, max: 13 })
    .withMessage("El teléfono debe tener entre 10 y 13 dígitos.")
    .custom(async (value, { req }) => {
      const existeUsuario = await Usuario.findOne({
        where: { telefono: value },
      });
      if (existeUsuario && existeUsuario.id !== parseInt(req.params.id)) {
        throw new Error("El teléfono ya está en uso.");
      }
      return true;
    }),

  body("nombre").optional().isString().bail().trim().notEmpty().withMessage("El nombre no puede estar vacío.").isLength({ max: 60 }),
  body("apellido").optional().isString().bail().trim().notEmpty().withMessage("El apellido no puede estar vacío.").isLength({ max: 60 }),
  body("dni").optional().isInt({ min: 1, max: 99999999 }).withMessage("El DNI debe tener entre 1 y 8 dígitos.").toInt(),

  // Validar usuario
  body("usuario")
    .optional()
    .isString()
    .bail()
    .trim()
    .isLength({ min: 4, max: 25 })
    .withMessage("El usuario debe tener entre 4 y 25 caracteres")
    .custom(async (usuario, { req }) => {
      const usuarioExistente = await Usuario.findOne({ where: { usuario } });
      if (usuarioExistente && usuarioExistente.id !== parseInt(req.params.id)) {
        throw new Error("El nombre de usuario ya está en uso por otro usuario");
      }
      return true;
    }),

  //validar el perfil
  /* body('perfil_id')
    .isInt().withMessage('El perfil debe ser un número entero.')
    .notEmpty().withMessage('El perfil es requerido.')
    .custom(async (value, { req }) => {
      // Obtener el usuario actual desde la base de datos según el ID
      const usuario = await Usuario.findOne({ where: { id: req.params.id } });
      
      // Verificar el perfil actual del usuario en la base de datos
      if (usuario.perfil_id === 2) {
        throw new Error('No tienes acceso para modificar este perfil.');
      }

      // Si el perfil es 1, permitimos la validación.
      return true;
    }),*/

  // Manejo de errores
  handleValidation,
];

module.exports = validarActualizarUsuario;
