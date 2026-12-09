const { body } = require("express-validator");
const { handleValidation } = require("./validate");
const { Pasajeros } = require("../models");
const { Op } = require("sequelize");

const validarActualizacionPasajero = [
  // Validaciones por cada campo de cada persona en el array
  body("nombre")
    .isString().withMessage("El nombre debe ser texto.")
    .bail()
    .trim()
    .isLength({ max: 60 })
    .notEmpty()
    .withMessage("El nombre es requerido.")
    .matches(/^[A-Za-zÁÉÍÓÚáéíóúÑñ\s]+$/)
    .withMessage("El nombre solo puede contener letras y espacios."),

  body("apellido")
    .isString().withMessage("El apellido debe ser texto.")
    .bail()
    .trim()
    .isLength({ max: 60 })
    .notEmpty()
    .withMessage("El apellido es requerido.")
    .matches(/^[A-Za-zÁÉÍÓÚáéíóúÑñ\s]+$/)
    .withMessage("El apellido solo puede contener letras y espacios."),

  body("dni")
    .notEmpty()
    .withMessage("El DNI es requerido.")
    .isInt({ min: 1, max: 99999999 })
    .withMessage("El DNI debe tener entre 4 y 8 dígitos.")
    .custom(async (value, { req }) => {
      const pasajeroExistente = await Pasajeros.findByPk(req.params.id);
      if (!pasajeroExistente) {
        throw new Error("Pasajero no encontrado.");
      }

      const pasajeroConMismoDni = await Pasajeros.findOne({
        where: {
          dni: value,
          reserva_id: pasajeroExistente.reserva_id,
          id: { [Op.ne]: req.params.id }, // excluye al pasajero actual
          eliminado: "no",
        },
      });

      if (pasajeroConMismoDni) {
        throw new Error("Ya hay otro pasajero con ese DNI en esta reserva.");
      }

      return true;
    }),

  body("ubicacionOrigen")
    .isString().withMessage("La ubicación de origen debe ser texto.")
    .bail()
    .trim()
    .isLength({ max: 150 })
    .notEmpty()
    .withMessage("La ubicación de origen es requerida."),

  body("origenLat").optional({ values: "null" }).isFloat({ min: -90, max: 90 }).withMessage("Latitud de subida inválida.").toFloat(),
  body("origenLng").optional({ values: "null" }).isFloat({ min: -180, max: 180 }).withMessage("Longitud de subida inválida.").toFloat(),
  body("destinoLat").optional({ values: "null" }).isFloat({ min: -90, max: 90 }).withMessage("Latitud de bajada inválida.").toFloat(),
  body("destinoLng").optional({ values: "null" }).isFloat({ min: -180, max: 180 }).withMessage("Longitud de bajada inválida.").toFloat(),

  body("ubicacionDestino")
    .isString().withMessage("La ubicación de destino debe ser texto.")
    .bail()
    .trim()
    .isLength({ max: 150 })
    .notEmpty()
    .withMessage("La ubicación de destino es requerida."),

  handleValidation,
];

module.exports = validarActualizacionPasajero;
