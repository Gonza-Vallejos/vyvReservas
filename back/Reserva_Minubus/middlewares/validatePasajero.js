const { body, validationResult } = require("express-validator");
const { handleValidation, sendValidationError } = require("./validate");

const validarPasajeros = [
  // Validamos que personas sea un array no vacío
  body("personas")
    .isArray({ min: 1, max: 60 })
    .withMessage("Debe enviar entre 1 y 60 pasajeros."),

  // Validaciones por cada campo de cada persona en el array
  body("personas.*.nombre")
    .isString().withMessage("El nombre debe ser texto.")
    .bail()
    .trim()
    .isLength({ max: 60 }).withMessage("El nombre es demasiado largo.")
    .notEmpty()
    .withMessage("El nombre es requerido.")
    .matches(/^[A-Za-zÁÉÍÓÚáéíóúÑñ\s]+$/)
    .withMessage("El nombre solo puede contener letras y espacios."),

  body("personas.*.apellido")
    .isString().withMessage("El apellido debe ser texto.")
    .bail()
    .trim()
    .isLength({ max: 60 }).withMessage("El apellido es demasiado largo.")
    .notEmpty()
    .withMessage("El apellido es requerido.")
    .matches(/^[A-Za-zÁÉÍÓÚáéíóúÑñ\s]+$/)
    .withMessage("El apellido solo puede contener letras y espacios."),

  body("personas.*.dni")
    .notEmpty()
    .withMessage("El DNI es requerido.")
    .isInt({ min: 1, max: 99999999 })
    .withMessage("El DNI debe tener entre 4 y 8 dígitos."),

  body("personas.*.ubicacionOrigen")
    .isString().withMessage("La ubicación de origen debe ser texto.")
    .bail()
    .trim()
    .isLength({ max: 150 }).withMessage("La ubicación de origen es demasiado larga.")
    .notEmpty()
    .withMessage("La ubicación de origen es requerida."),

  body("personas.*.ubicacionDestino")
    .isString().withMessage("La ubicación de destino debe ser texto.")
    .bail()
    .trim()
    .isLength({ max: 150 }).withMessage("La ubicación de destino es demasiado larga.")
    .notEmpty()
    .withMessage("La ubicación de destino es requerida."),

  // Coordenadas opcionales del punto elegido (sugerencia o mapa).
  body("personas.*.origenLat").optional({ values: "null" }).isFloat({ min: -90, max: 90 }).withMessage("Latitud de subida inválida.").toFloat(),
  body("personas.*.origenLng").optional({ values: "null" }).isFloat({ min: -180, max: 180 }).withMessage("Longitud de subida inválida.").toFloat(),
  body("personas.*.destinoLat").optional({ values: "null" }).isFloat({ min: -90, max: 90 }).withMessage("Latitud de bajada inválida.").toFloat(),
  body("personas.*.destinoLng").optional({ values: "null" }).isFloat({ min: -180, max: 180 }).withMessage("Longitud de bajada inválida.").toFloat(),

  body("personas.*.numeroAsiento")
    .optional({ checkFalsy: true })
    .isInt({ min: 1 })
    .withMessage("El número de asiento debe ser un entero positivo."),

  // Validación personalizada para DNI y asientos duplicados en el array
  (req, res, next) => {
    const errores = validationResult(req);
    if (!errores.isEmpty()) return handleValidation(req, res, next);

    const dnis = new Set();
    const asientos = new Set();
    for (const persona of req.body.personas) {
      if (dnis.has(persona.dni)) {
        return sendValidationError(res, [
          { field: "personas", path: "personas", msg: `El DNI ${persona.dni} está duplicado en los pasajeros.`, location: "body" },
        ]);
      }
      dnis.add(persona.dni);

      const seatNum = Number(persona.numeroAsiento || persona.seatNumber);
      if (seatNum && !isNaN(seatNum)) {
        if (asientos.has(seatNum)) {
          return sendValidationError(res, [
            { field: "personas", path: "personas", msg: `El asiento #${seatNum} está seleccionado más de una vez en esta reserva.`, location: "body" },
          ]);
        }
        asientos.add(seatNum);
      }
    }

    next();
  },
];

module.exports = validarPasajeros;
