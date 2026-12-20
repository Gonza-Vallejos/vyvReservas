const pagoService = require("../services/pagoService");
const cobrosService = require("../services/cobrosService");
const { sendSuccess, sendError } = require("../utils/responseHandler");
const { parsePagination, buildMeta } = require("../utils/pagination");
const { isAdmin } = require("../middlewares/accessControl");
const crypto = require("crypto");

/**
 * Verifica la firma x-signature de los webhooks de Mercado Pago.
 * https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks
 * Si MERCADO_PAGO_WEBHOOK_SECRET no está definido, no se verifica (se avisa en el log).
 */
const firmaWebhookValida = (req) => {
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  if (!secret) return true;

  const signature = req.get("x-signature") || "";
  const requestId = req.get("x-request-id") || "";
  const parts = Object.fromEntries(
    signature.split(",").map((kv) => kv.split("=").map((x) => x && x.trim()))
  );
  const { ts, v1 } = parts;
  if (!ts || !v1) return false;

  let dataId = String(req.query["data.id"] ?? req.body?.data?.id ?? "");
  if (/^[a-z0-9]+$/i.test(dataId)) dataId = dataId.toLowerCase();

  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const expected = crypto.createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(String(v1), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

exports.crearPreferencia = async (req, res) => {
  try {
    const { reserva_id } = req.body;
    const origin = req.get("origin") || req.get("referer");
    let frontendUrl = process.env.FRONTEND_URL;
    if (!frontendUrl && origin) {
      try {
        frontendUrl = new URL(origin).origin;
      } catch (_) {}
    }
    if (!frontendUrl) frontendUrl = "http://localhost:5173";

    const apiBaseUrl = `${req.protocol}://${req.get("host")}`;
    const resultado = await pagoService.crearPreferencia(reserva_id, apiBaseUrl, frontendUrl);
    sendSuccess(res, resultado, "Preferencia de pago creada", 201);
  } catch (error) {
    console.error("Error al crear preferencia:", error);
    const messages = {
      MP_NOT_CONFIGURED: "Mercado Pago no está configurado",
      RESERVA_NO_ENCONTRADA: "Reserva no encontrada",
      VIAJE_NO_ENCONTRADO: "Viaje no encontrado"
    };
    sendError(res, messages[error.message] || error.message || "Error al crear la preferencia de pago", error.status || error.statusCode || 400, error);
  }
};

exports.webhook = async (req, res) => {
  if (req.method === "POST" && !firmaWebhookValida(req)) {
    console.warn(JSON.stringify({ level: "warn", event: "mp_webhook_invalid_signature", requestId: req.requestId }));
    return sendError(res, "Firma inválida", 401);
  }
  if (!process.env.MERCADO_PAGO_WEBHOOK_SECRET) {
    console.warn(JSON.stringify({ level: "warn", event: "mp_webhook_signature_not_configured" }));
  }
  try {
    // Mercado Pago envía IPN por GET y webhooks por POST
    const payload = req.method === 'GET' ? req.query : req.body;
    const { type, topic, data, id } = payload;
    const notificationTopic = topic || type;
    const resourceId = data?.id || id;

    // Responder rápido a Mercado Pago (siempre 200)
    sendSuccess(res, { received: true });

    // Procesar en segundo plano
    if (notificationTopic && resourceId) {
      try {
        const empresaId = Number(req.query.empresa_id) || null;
        await pagoService.procesarWebhook(notificationTopic, resourceId, payload, empresaId);
      } catch (bgError) {
        console.error("Error procesando notificación en segundo plano:", bgError);
      }
    }
  } catch (error) {
    console.error("Error en webhook:", error);
    if (!res.headersSent) sendError(res, "Error al procesar notificación", 500, error);
  }
};

exports.obtenerPagosPorReserva = async (req, res) => {
  try {
    const pagos = await pagoService.obtenerPagosPorReserva(req.params.reservaId);
    sendSuccess(res, pagos);
  } catch (error) {
    sendError(res, "Error al obtener pagos", 500, error);
  }
};

exports.obtenerEstadoPago = async (req, res) => {
  try {
    const estado = await pagoService.obtenerEstadoPago(req.params.reservaId);
    sendSuccess(res, estado);
  } catch (error) {
    console.error("Error al obtener estado de pago:", error);
    const messages = {
      RESERVA_NO_ENCONTRADA: "Reserva no encontrada"
    };
    sendError(res, messages[error.message] || "Error al obtener estado de pago", 400, error);
  }
};

/**
 * Obtener métricas globales de comisiones y recaudación para el Super Admin
 */
exports.obtenerMetricasComisiones = async (req, res) => {
  try {
    const metricas = await pagoService.obtenerMetricasComisiones();
    sendSuccess(res, metricas, "Métricas de comisiones obtenidas");
  } catch (error) {
    console.error("Error al obtener métricas de comisiones:", error);
    sendError(res, "Error al obtener las métricas de comisiones", 500, error);
  }
};

/**
 * Actualizar el porcentaje de comisión que la plataforma cobra a una empresa
 */
exports.actualizarComisionEmpresa = async (req, res) => {
  try {
    const { comision_porcentaje } = req.body;
    const resultado = await pagoService.actualizarComisionEmpresa(req.params.empresaId, comision_porcentaje);
    sendSuccess(res, resultado, "Comisión de la empresa actualizada correctamente");
  } catch (error) {
    console.error("Error al actualizar comisión de empresa:", error);
    sendError(res, error.message || "Error al actualizar la comisión", error.status || error.statusCode || 400, error);
  }
};

/**
 * Obtener la URL de autorización OAuth para que una empresa vincule su cuenta de Mercado Pago
 */
exports.generarUrlOAuth = async (req, res) => {
  try {
    const resultado = pagoService.generarUrlOAuth(req.params.empresaId, req.query.redirect_uri);
    sendSuccess(res, resultado);
  } catch (error) {
    console.error("Error generando URL OAuth:", error);
    sendError(res, "Error al generar la URL de vinculación", 500, error);
  }
};

/**
 * Vincular la cuenta de Mercado Pago de una empresa (por código OAuth o credenciales directas)
 */
exports.vincularMercadoPago = async (req, res) => {
  try {
    const { empresaId } = req.params;
    const { code, accessToken, publicKey, userId, redirectUri } = req.body;

    let resultado;
    if (code) {
      resultado = await pagoService.vincularCuentaEmpresa(empresaId, code, redirectUri);
    } else if (accessToken) {
      resultado = await pagoService.configurarCredencialesEmpresa(empresaId, { accessToken, publicKey, userId });
    } else {
      return sendError(res, "Debes proporcionar un 'code' de autorización OAuth o un 'accessToken'", 400);
    }

    sendSuccess(res, resultado, "Cuenta de Mercado Pago vinculada exitosamente");
  } catch (error) {
    console.error("Error vinculando Mercado Pago:", error);
    sendError(res, error.message || "Error al vincular cuenta de Mercado Pago", error.status || error.statusCode || 500, error);
  }
};

/**
 * Desvincular la cuenta de Mercado Pago de una empresa
 */
exports.desvincularMercadoPago = async (req, res) => {
  try {
    const resultado = await pagoService.desvincularEmpresa(req.params.empresaId);
    sendSuccess(res, resultado, "Cuenta de Mercado Pago desvinculada exitosamente");
  } catch (error) {
    console.error("Error desvinculando Mercado Pago:", error);
    sendError(res, error.message || "Error al desvincular cuenta", error.status || error.statusCode || 500, error);
  }
};

/**
 * GET /pagos/oauth/callback — Mercado Pago redirige acá el navegador del dueño de la
 * empresa después de autorizar. El `state` viene firmado (ver pagoService), así que
 * identifica a la empresa sin necesitar sesión. Termina redirigiendo a la web.
 */
exports.oauthCallback = async (req, res) => {
  const web = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");
  const volver = (resultado) => res.redirect(302, `${web}/dashboard?mp=${resultado}`);

  const empresaId = pagoService.verificarEstadoOAuth(req.query.state);
  if (!empresaId) return volver("estado-invalido");
  if (req.query.error || typeof req.query.code !== "string" || !req.query.code) return volver("cancelado");

  try {
    await pagoService.vincularCuentaEmpresa(empresaId, req.query.code);
    return volver("vinculado");
  } catch (error) {
    console.error("Error en callback OAuth de Mercado Pago:", error.message);
    return volver("error");
  }
};

/**
 * GET /api/v1/pagos — pagos online y cobros de mostrador, con resumen y totales por día.
 * El admin ve todo (o ?empresaId=); el dueño de una empresa, solo lo suyo.
 */
exports.listarCobros = async (req, res) => {
  try {
    const pagination = parsePagination(req);
    const { desde, hasta, estado, tipo, registradoPor } = req.query;
    const empresaId = isAdmin(req.usuario) ? req.query.empresaId || null : req.usuario.id_empresa;
    const r = await cobrosService.listar({ desde, hasta, estado, tipo, empresaId, registradoPor }, pagination);
    res.status(200).json({
      success: true,
      message: "Pagos obtenidos",
      data: r.rows,
      meta: buildMeta(pagination, r.count),
      resumen: r.resumen,
      porDia: r.porDia,
      porCobrador: r.porCobrador,
    });
  } catch (error) {
    sendError(res, "Error al obtener los pagos", 500, error);
  }
};
