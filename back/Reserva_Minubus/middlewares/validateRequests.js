/**
 * Validadores de endpoints que antes no validaban nada.
 * Cada campo se valida por tipo y largo; los campos que no figuran acá
 * no se usan en el controlador/servicio correspondiente.
 */
const { body, param, query } = require("express-validator");
const { handleValidation } = require("./validate");
const { esEndpointPermitido, normalizarSuscripcion } = require("../utils/pushWeb");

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
  body("formaPago")
    .isString().withMessage("La forma de pago es requerida.")
    .bail()
    .trim()
    .isLength({ min: 1, max: 50 }).withMessage("La forma de pago debe tener entre 1 y 50 caracteres."),
  body("descuento").optional({ values: "null" }).isFloat({ min: 0 }).withMessage("El descuento debe ser un número positivo.").toFloat(),
  handleValidation,
];

const cambioPerfil = [
  body("perfil_id")
    .exists({ values: "null" }).withMessage("El perfil es requerido.")
    .bail()
    .isInt({ min: 2, max: 5 }).withMessage("El perfil debe ser 2 (cliente), 3 (mostrador), 4 (chofer) o 5 (empresa).")
    .toInt(),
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

// ?empresaId= opcional en los listados del admin (viajes, reservas, usuarios).
const filtroEmpresa = [
  query("empresaId")
    .optional({ values: "falsy" })
    .isInt({ min: 1 }).withMessage("empresaId debe ser un número entero positivo.")
    .toInt(),
  handleValidation,
];

const fechaQuery = (campo) =>
  query(campo)
    .optional({ values: "falsy" })
    .isISO8601({ strict: true }).withMessage(`${campo} debe ser una fecha AAAA-MM-DD.`)
    .bail()
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage(`${campo} debe ser una fecha AAAA-MM-DD.`);

// GET /pagos: ?desde&hasta (días en horario de Argentina), ?estado, ?tipo, ?empresaId
const filtroCobros = [
  fechaQuery("desde"),
  fechaQuery("hasta")
    .custom((hasta, { req }) => !req.query.desde || hasta >= req.query.desde)
    .withMessage("hasta no puede ser anterior a desde."),
  query("estado").optional({ values: "falsy" })
    .isIn(["aprobado", "pendiente", "rechazado", "cancelado"]).withMessage("estado inválido."),
  query("tipo").optional({ values: "falsy" })
    .isIn(["mercadopago", "mostrador"]).withMessage("tipo inválido."),
  query("empresaId").optional({ values: "falsy" })
    .isInt({ min: 1 }).withMessage("empresaId debe ser un número entero positivo.")
    .toInt(),
  query("registradoPor").optional({ values: "falsy" })
    .isInt({ min: 1 }).withMessage("registradoPor debe ser un número entero positivo.")
    .toInt(),
  handleValidation,
];

const geoBuscar = [
  query("q").isString().bail().trim().isLength({ min: 3, max: 150 }).withMessage("Escribí al menos 3 letras."),
  query("cerca").optional({ values: "falsy" }).isString().bail().trim().isLength({ max: 100 }),
  handleValidation,
];

const geoPunto = [
  query("lat").isFloat({ min: -90, max: 90 }).withMessage("lat inválida.").toFloat(),
  query("lng").isFloat({ min: -180, max: 180 }).withMessage("lng inválida.").toFloat(),
  handleValidation,
];

const geoLocalidad = [
  query("nombre").isString().bail().trim().isLength({ min: 2, max: 100 }).withMessage("nombre es requerido."),
  handleValidation,
];

// Token de Expo: ExponentPushToken[...] (el servicio vuelve a validarlo antes de guardar).
const TOKEN_EXPO = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/;
const esWeb = (req) => req.body?.plataforma === "web";

// Teléfono: { token, plataforma: android|ios }. Navegador: { plataforma: "web", suscripcion }.
const dispositivoPush = [
  body("plataforma").isIn(["android", "ios", "web"]).withMessage("La plataforma debe ser android, ios o web."),
  body("token")
    .if((_v, { req }) => !esWeb(req))
    .isString().withMessage("El token del dispositivo es requerido.")
    .bail()
    .trim()
    .isLength({ max: 255 })
    .matches(TOKEN_EXPO).withMessage("Token de dispositivo inválido."),
  body("suscripcion")
    .if((_v, { req }) => esWeb(req))
    .custom((valor) => {
      if (!normalizarSuscripcion(valor)) throw new Error("Suscripción de notificaciones inválida.");
      return true;
    }),
  handleValidation,
];

// Baja: el token de Expo o, en la web, el endpoint de la suscripción.
const tokenPush = [
  body("token")
    .isString().withMessage("El token del dispositivo es requerido.")
    .bail()
    .trim()
    .custom((valor) => {
      if (TOKEN_EXPO.test(valor) || esEndpointPermitido(valor)) return true;
      throw new Error("Token de dispositivo inválido.");
    }),
  handleValidation,
];

const marcarLeida = [
  body("leida").isBoolean({ strict: true }).withMessage("'leida' debe ser true o false."),
  handleValidation,
];

const eliminarCuenta = [
  body("contrasenia")
    .isString().withMessage("Ingresá tu contraseña para confirmar.")
    .bail()
    .isLength({ min: 1, max: 128 }).withMessage("Ingresá tu contraseña para confirmar."),
  handleValidation,
];

module.exports = {
  dispositivoPush,
  tokenPush,
  marcarLeida,
  eliminarCuenta,
  geoBuscar,
  geoPunto,
  geoLocalidad,
  filtroCobros,
  filtroEmpresa,
  login,
  recuperarContrasenia,
  tokenVerificacion,
  crearPreferencia,
  comisionEmpresa,
  vincularMercadoPago,
  crearVenta,
  cambioPerfil,
  empresaDelToken,
  normalizarPasajeros,
};
