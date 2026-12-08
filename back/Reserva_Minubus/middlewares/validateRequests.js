/**
 * Validadores de endpoints que antes no validaban nada.
 * Cada campo se valida por tipo y largo; los campos que no figuran acá
 * no se usan en el controlador/servicio correspondiente.
 */
const { body, param } = require("express-validator");
const { handleValidation } = require("./validate");

const idBody = (field, label) =>
  body(field)
    .exists({ values: "falsy" }).withMessage(`${label} es requerido.`)
    .bail()
    .isInt({ min: 1 }).withMessage(`${label} debe ser un número entero positivo.`)
    .toInt();

const login = [
  body("usuario")
    .isString().withMessage("El usuario es requerido.")
    .bail()
    .trim()
    .isLength({ min: 1, max: 100 }).withMessage("El usuario es requerido."),
  body("contrasenia")
    .isString().withMessage("La contraseña es requerida.")
    .bail()
    .isLength({ min: 1, max: 128 }).withMessage("La contraseña es requerida."),
  handleValidation,
];

const recuperarContrasenia = [
  body("email")
    .isEmail().withMessage("Ingresá un correo electrónico válido.")
    .isLength({ max: 254 })
    .normalizeEmail({ gmail_remove_dots: false }),
  handleValidation,
];

const tokenVerificacion = [
  param("token").isUUID().withMessage("Token inválido."),
  handleValidation,
];

const crearPreferencia = [idBody("reserva_id", "El ID de la reserva"), handleValidation];

const comisionEmpresa = [
  body("comision_porcentaje")
    .exists({ values: "null" }).withMessage("El porcentaje de comisión es requerido.")
    .bail()
    .isFloat({ min: 0, max: 100 }).withMessage("El porcentaje de comisión debe estar entre 0 y 100.")
    .toFloat(),
  handleValidation,
];

const vincularMercadoPago = [
  body("code").optional({ values: "falsy" }).isString().isLength({ max: 512 }).withMessage("Código OAuth inválido."),
  body("redirectUri").optional({ values: "falsy" }).isURL({ require_protocol: true }).withMessage("redirectUri inválida."),
  body("accessToken")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .matches(/^(APP_USR|TEST)-[A-Za-z0-9-]{10,}$/).withMessage("El access token debe empezar con APP_USR- o TEST-."),
  body("publicKey")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .matches(/^(APP_USR|TEST)-[A-Za-z0-9-]{10,}$/).withMessage("La public key debe empezar con APP_USR- o TEST-."),
  body("userId").optional({ values: "falsy" }).isNumeric().withMessage("userId debe ser numérico."),
  body().custom((value) => {
    if (!value?.code && !value?.accessToken) {
      throw new Error("Debés enviar un 'code' de autorización OAuth o un 'accessToken'.");
    }
    return true;
  }),
  handleValidation,
];

const crearVenta = [
  idBody("reserva_id", "El ID de la reserva"),
  body("totalVentas").isInt({ min: 1, max: 100 }).withMessage("totalVentas debe ser un entero entre 1 y 100.").toInt(),
  body("fecha").optional().isISO8601().withMessage("La fecha no es válida.").toDate(),
  body("hora").optional().matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/).withMessage("La hora debe ser HH:mm."),
  body("detalle").optional().isObject().withMessage("El detalle debe ser un objeto."),
  body("detalle.descuento").optional().isFloat({ min: 0 }).withMessage("El descuento debe ser un número positivo.").toFloat(),
  body("detalle.formaPago").optional().isString().trim().isLength({ max: 50 }),
  handleValidation,
];

/**
 * Para personal de empresa, la empresa sale del token (no del body), antes de validar.
 */
const empresaDelToken = (req, res, next) => {
  const { isAdmin } = require("./accessControl");
  if (!isAdmin(req.usuario)) {
    req.body = { ...req.body, empresa_id: req.usuario.id_empresa };
  }
  next();
};

/** La app y la web mandan los pasajeros como `personas` o `pasajeros`: se unifica. */
const normalizarPasajeros = (req, res, next) => {
  if (!Array.isArray(req.body?.personas) && Array.isArray(req.body?.pasajeros)) {
    req.body.personas = req.body.pasajeros;
  }
  delete req.body.pasajeros;
  next();
};

module.exports = {
  login,
  recuperarContrasenia,
  tokenVerificacion,
  crearPreferencia,
  comisionEmpresa,
  vincularMercadoPago,
  crearVenta,
  empresaDelToken,
  normalizarPasajeros,
};
