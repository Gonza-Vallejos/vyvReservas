const { body } = require("express-validator");
const { handleValidation } = require("./validate");
const { MedioTransporte } = require("../models");

// Middleware para validar y sanitizar los datos del viaje
const validarViaje = [
  body("origenLocalidad")
    .isString().withMessage("El origen debe ser texto.")
    .bail()
    .trim()
    .isLength({ max: 100 }).withMessage("El origen es demasiado largo.")
    .notEmpty()
    .withMessage("El origen es requerido."),
  body("destinoLocalidad")
    .isString().withMessage("El destino debe ser texto.")
    .bail()
    .trim()
    .isLength({ max: 100 }).withMessage("El destino es demasiado largo.")
    .notEmpty()
    .withMessage("El destino es requerido."),
  body("horarioSalida")
    .notEmpty()
    .withMessage("El horario de salida es requerido.")
    .matches(/^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/)
    .withMessage("El formato del horario de salida no es válido. Use HH:mm o HH:mm:ss.")
    .custom((value) => {
      const parts = value.split(":");
      const date = new Date();
      date.setHours(parseInt(parts[0], 10), parseInt(parts[1], 10), parts[2] ? parseInt(parts[2], 10) : 0, 0);
      return date;
    }),
  body("fechaViaje")
    .notEmpty()
    .withMessage("La fecha del viaje es requerida.")
    .isISO8601()
    .withMessage("El formato de la fecha no es válido.")
    .toDate(),
  body("precio")
    .isFloat({ min: 0, max: 10000000 })
    .withMessage("El precio debe ser un número positivo.")
    .notEmpty()
    .withMessage("El precio es requerido."),
  body("usuarioEmpresa_id")
    .isInt({ min: 1 })
    .withMessage("Debés seleccionar un chofer válido.")
    .toInt(),
  body("medioTransporte_id")
    .isInt()
    .withMessage(
      "El identificador del medio de transporte debe ser un número entero."
    )
    .notEmpty()
    .withMessage("El identificador del medio de transporte es requerido.")
    .custom(async (value) => {
      const existeMedioTransporte = await MedioTransporte.findOne({
        where: { id: value },
      });
      if (!existeMedioTransporte) {
        throw new Error("El medio de transporte no existe.");
      }
      return true;
    }),

  // Manejar los errores de validación
  handleValidation,
];

module.exports = validarViaje;
