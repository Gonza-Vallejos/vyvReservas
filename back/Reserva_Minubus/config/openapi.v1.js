/**
 * Especificación OpenAPI 3 de /api/v1 (se sirve en /api-docs y /api-docs.json).
 * Se genera a partir de una tabla de endpoints para mantenerla junto con routes/v1.
 */
const ROLES = {
  admin: "Administrador",
  empresa: "Dueño de empresa",
  mostrador: "Mostrador",
  chofer: "Chofer",
  cliente: "Cliente",
};

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const idParam = (name = "id", description = "ID") => ({
  name, in: "path", required: true, description, schema: { type: "integer", minimum: 1 },
});

// [método, ruta, resumen, roles (null = público), { body, query, list, created, params, tag }]
const E = [
  // Auth
  ["post", "/auth/login", "Iniciar sesión", null, { tag: "Auth", body: "Login", desc: "Con header `X-Session-Auth: cookie` además setea una cookie httpOnly de sesión." }],
  ["post", "/auth/logout", "Cerrar sesión (borra la cookie)", null, { tag: "Auth" }],
  ["get", "/auth/me", "Usuario de la sesión actual", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Auth" }],
  ["delete", "/auth/cuenta", "Eliminar la cuenta propia", ["cliente"], { tag: "Auth", body: "EliminarCuenta", desc: "Pide la contraseña. Anonimiza los datos del usuario y de los pasajeros de sus reservas (se conservan montos y fechas de pagos y ventas), cierra la sesión y la invalida. 409 `RESERVAS_ACTIVAS` si tiene reservas para viajes que no salieron; 409 `CUENTA_NO_ELIMINABLE` para cuentas de empresa o personal (las da de baja el administrador); 400 `CONTRASENIA_INCORRECTA`." }],
  ["get", "/auth/verificar/{token}", "Verificar email (link del correo; redirige a la app)", null, { tag: "Auth", params: [{ name: "token", in: "path", required: true, schema: { type: "string", format: "uuid" } }] }],
  ["post", "/auth/reenviar-verificacion", "Reenviar email de verificación", null, { tag: "Auth", body: "Email" }],
  ["post", "/auth/recuperar-contrasenia", "Pedir email de recuperación", null, { tag: "Auth", body: "Email" }],
  ["post", "/auth/resetear-contrasenia/{token}", "Cambiar contraseña con el token del email", null, { tag: "Auth", body: "ResetContrasenia", params: [{ name: "token", in: "path", required: true, schema: { type: "string", pattern: "^[a-f0-9]{64}$" } }] }],

  // Usuarios
  ["get", "/usuarios", "Listar usuarios (con su empresa)", ["admin"], { tag: "Usuarios", list: true, empresaFilter: true }],
  ["post", "/usuarios", "Registrarse como cliente (envía email de verificación)", null, { tag: "Usuarios", body: "Registro", created: true }],
  ["get", "/usuarios/{id}", "Ver usuario (propio; admin; dueño/mostrador sobre su personal)", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Usuarios", params: [idParam()] }],
  ["patch", "/usuarios/{id}", "Actualizar datos (también PUT)", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Usuarios", params: [idParam()], body: "UsuarioUpdate" }],
  ["delete", "/usuarios/{id}", "Dar de baja (admin; dueño sobre sus empleados)", ["admin", "empresa"], { tag: "Usuarios", params: [idParam()] }],
  ["put", "/usuarios/{id}/perfil", "Cambiar perfil (admin: cliente/mostrador/chofer/empresa; dueño: chofer ⇄ mostrador de su personal)", ["admin", "empresa"], { tag: "Usuarios", params: [idParam()], body: "CambioPerfil" }],
  ["put", "/usuarios/{id}/contrasenia", "Cambiar contraseña propia", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Usuarios", params: [idParam()], body: "CambioContrasenia" }],
  ["get", "/usuarios/{id}/empresa", "Empresa a la que pertenece el usuario", ["admin", "empresa", "mostrador"], { tag: "Usuarios", params: [idParam()] }],
  ["get", "/usuarios/{id}/viajes", "Viajes asignados a un chofer", ["admin", "empresa", "mostrador", "chofer"], { tag: "Usuarios", params: [idParam("id", "ID de usuario del chofer")] }],

  // Empresas
  ["get", "/empresas", "Listar empresas", ["admin"], { tag: "Empresas", list: true }],
  ["post", "/empresas", "Crear empresa", ["admin"], { tag: "Empresas", body: "Empresa", created: true }],
  ["get", "/empresas/{id}", "Ver empresa", ["admin", "empresa"], { tag: "Empresas", params: [idParam()] }],
  ["patch", "/empresas/{id}", "Actualizar empresa (también PUT)", ["admin", "empresa"], { tag: "Empresas", params: [idParam()], body: "EmpresaUpdate" }],
  ["delete", "/empresas/{id}", "Dar de baja empresa", ["admin"], { tag: "Empresas", params: [idParam()] }],
  ["put", "/empresas/{id}/dueno", "Asignar dueño", ["admin"], { tag: "Empresas", params: [idParam()], body: "AsignarDueno" }],
  ["put", "/empresas/{empresaId}/comision", "Fijar comisión de la plataforma", ["admin"], { tag: "Empresas", params: [idParam("empresaId")], body: "Comision" }],
  ["get", "/empresas/{id}/usuarios", "Personal de la empresa", ["admin", "empresa", "mostrador"], { tag: "Empresas", params: [idParam()] }],
  ["post", "/empresas/{id}/empleados", "Dar de alta un empleado (chofer o mostrador)", ["admin", "empresa"], { tag: "Empresas", params: [idParam()], body: "Empleado", created: true }],
  ["put", "/empresas/{empresaId}/usuarios/{id}", "Asociar un usuario existente a la empresa", ["admin", "empresa"], { tag: "Empresas", params: [idParam("empresaId"), idParam("id", "ID de usuario")] }],
  ["delete", "/empresas/{empresaId}/usuarios/{id}", "Desasociar usuario", ["admin"], { tag: "Empresas", params: [idParam("empresaId"), idParam("id", "ID de usuario")] }],
  ["get", "/empresas/{id}/choferes", "Choferes de la empresa", ["admin", "empresa", "mostrador"], { tag: "Empresas", params: [idParam()] }],
  ["get", "/empresas/{id}/transportes", "Transportes de la empresa", ["admin", "empresa", "mostrador"], { tag: "Empresas", params: [idParam()], list: true }],
  ["get", "/empresas/{id}/viajes", "Viajes de la empresa", ["admin", "empresa", "mostrador"], { tag: "Empresas", params: [idParam()], list: true }],
  ["get", "/empresas/{id}/reservas", "Reservas de la empresa", ["admin", "empresa", "mostrador"], { tag: "Empresas", params: [idParam()], list: true }],
  ["get", "/empresas/{id}/reportes/top-clientes", "Clientes con más reservas pagadas", ["admin", "empresa", "mostrador"], { tag: "Reportes", params: [idParam()] }],
  ["get", "/empresas/{id}/reportes/ganancia-total", "Recaudado, comisión y neto (pagos aprobados)", ["admin", "empresa", "mostrador"], { tag: "Reportes", params: [idParam()] }],
  ["get", "/empresas/{id}/reportes/ganancia-por-viaje", "Neto por viaje", ["admin", "empresa", "mostrador"], { tag: "Reportes", params: [idParam()] }],
  ["get", "/empresas/{id}/reportes/reservas-sin-pago", "Reservas de viajes pasados sin pago", ["admin", "empresa", "mostrador"], { tag: "Reportes", params: [idParam()] }],
  ["get", "/empresas/{id}/reportes/viajes-mas-reservados", "Viajes con más reservas y pasajeros", ["admin", "empresa", "mostrador"], { tag: "Reportes", params: [idParam()] }],
  ["get", "/empresas/{id}/reportes/viajes-por-transporte", "Transportes con sus viajes", ["admin", "empresa", "mostrador"], { tag: "Reportes", params: [idParam()] }],
  ["get", "/empresas/{id}/reportes/pasajeros", "Pasajeros de la empresa con su viaje", ["admin", "empresa", "mostrador"], { tag: "Reportes", params: [idParam()] }],
  ["get", "/empresas/{empresaId}/mercado-pago/oauth-url", "URL para vincular Mercado Pago (OAuth)", ["admin", "empresa"], { tag: "Mercado Pago", params: [idParam("empresaId")] }],
  ["put", "/empresas/{empresaId}/mercado-pago", "Vincular Mercado Pago (code OAuth o access token)", ["admin", "empresa"], { tag: "Mercado Pago", params: [idParam("empresaId")], body: "VincularMP" }],
  ["delete", "/empresas/{empresaId}/mercado-pago", "Desvincular Mercado Pago", ["admin", "empresa"], { tag: "Mercado Pago", params: [idParam("empresaId")] }],

  // Transportes
  ["get", "/transportes", "Listar transportes (admin: todos; resto: de su empresa)", ["admin", "empresa", "mostrador"], { tag: "Transportes", list: true }],
  ["post", "/transportes", "Crear transporte (en la empresa del usuario)", ["admin", "empresa", "mostrador"], { tag: "Transportes", body: "Transporte", created: true }],
  ["get", "/transportes/{id}", "Ver transporte", ["admin", "empresa", "mostrador"], { tag: "Transportes", params: [idParam()] }],
  ["put", "/transportes/{id}", "Actualizar transporte (409 si la capacidad queda debajo de lo vendido)", ["admin", "empresa", "mostrador"], { tag: "Transportes", params: [idParam()], body: "TransporteUpdate" }],
  ["delete", "/transportes/{id}", "Dar de baja (falla si tiene viajes)", ["admin", "empresa", "mostrador"], { tag: "Transportes", params: [idParam()] }],
  ["get", "/transportes/{id}/viajes", "Viajes del transporte", ["admin", "empresa", "mostrador"], { tag: "Transportes", params: [idParam()] }],
  ["get", "/transportes/{id}/estado", "¿Tiene reservas en viajes futuros?", ["admin", "empresa", "mostrador"], { tag: "Transportes", params: [idParam()] }],

  // Viajes
  ["get", "/viajes", "Listar viajes (admin: todos; resto: de su empresa)", ["admin", "empresa", "mostrador"], { tag: "Viajes", list: true, empresaFilter: true }],
  ["get", "/viajes/disponibles", "Buscar viajes con lugar (público)", null, { tag: "Viajes", list: true, query: ["origen", "destino", "fecha"] }],
  ["post", "/viajes", "Crear viaje", ["empresa", "mostrador"], { tag: "Viajes", body: "Viaje", created: true }],
  ["get", "/viajes/{id}", "Ver viaje", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Viajes", params: [idParam()] }],
  ["put", "/viajes/{id}", "Actualizar viaje", ["empresa", "mostrador"], { tag: "Viajes", params: [idParam()], body: "Viaje" }],
  ["delete", "/viajes/{id}", "Dar de baja viaje (falla si tiene reservas o ya ocurrió)", ["empresa", "mostrador"], { tag: "Viajes", params: [idParam()] }],
  ["get", "/viajes/{id}/asientos", "Mapa de asientos (datos de pasajeros solo para la empresa del viaje)", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Viajes", params: [idParam()] }],
  ["get", "/viajes/{id}/pasajeros", "Pasajeros del viaje", ["admin", "empresa", "mostrador", "chofer"], { tag: "Viajes", params: [idParam()] }],
  ["get", "/viajes/{id}/recorrido", "Recorrido del viaje: orden de subidas y bajadas más corto, con trazado", ["admin", "empresa", "mostrador", "chofer"], { tag: "Viajes", params: [idParam()], desc: "Tramo 1: subidas en el origen, terminando hacia el destino. Tramo 2: bajadas en el destino. Pasajeros con la misma dirección comparten parada. Las direcciones sin coordenadas se ubican por texto (`aproximado: true`). `optimizacion`: `openrouteservice` si está ORS_API_KEY, si no `aproximado`. Incluye `enlacesGoogleMaps` para navegar." }],
  ["get", "/viajes/{id}/reservas", "Reservas del viaje con pasajeros y cliente (chofer: solo viajes asignados a él)", ["admin", "empresa", "mostrador", "chofer"], { tag: "Viajes", params: [idParam()] }],

  // Reservas
  ["get", "/reservas", "Listar reservas (admin: todas; empresa/mostrador: de su empresa; cliente: propias)", ["admin", "empresa", "mostrador", "cliente"], { tag: "Reservas", list: true, empresaFilter: true }],
  ["post", "/reservas", "Crear reserva (el cliente reserva siempre a su nombre)", ["admin", "mostrador", "cliente"], { tag: "Reservas", body: "Reserva", created: true, desc: "400 `PASAJERO_YA_EN_VIAJE` si algún pasajero (por DNI) ya tiene lugar en ese viaje en otra reserva activa. 409 `SEAT_ALREADY_TAKEN` si un asiento elegido ya está ocupado." }],
  ["get", "/reservas/{id}", "Ver reserva", ["admin", "empresa", "mostrador", "cliente"], { tag: "Reservas", params: [idParam()] }],
  ["delete", "/reservas/{id}", "Cancelar reserva (libera los asientos)", ["admin", "empresa", "mostrador", "cliente"], { tag: "Reservas", params: [idParam()] }],
  ["get", "/reservas/{id}/pasajeros", "Pasajeros de la reserva", ["admin", "empresa", "mostrador", "cliente"], { tag: "Reservas", params: [idParam()] }],
  ["get", "/reservas/{reservaId}/pagos", "Historial de pagos", ["admin", "empresa", "mostrador", "cliente"], { tag: "Pagos", params: [idParam("reservaId")] }],
  ["post", "/reservas/{reservaId}/pagos", "Iniciar pago en Mercado Pago (409 si ya está pagada)", ["admin", "mostrador", "cliente"], { tag: "Pagos", params: [idParam("reservaId")], created: true }],
  ["get", "/reservas/{reservaId}/estado-pago", "Estado del pago", ["admin", "empresa", "mostrador", "cliente"], { tag: "Pagos", params: [idParam("reservaId")] }],
  ["get", "/reservas/{id}/venta", "Venta (comprobante) de la reserva", ["admin", "mostrador", "cliente"], { tag: "Ventas", params: [idParam()] }],
  ["get", "/reservas/{id}/comprobante", "Comprobante de pago de la reserva (online o en mostrador)", ["admin", "mostrador", "cliente"], { tag: "Ventas", params: [idParam()], desc: "Datos para el comprobante: empresa, cliente, viaje, pasajeros, forma de pago y montos. `medioPago`: online o mostrador. 404 `RESERVA_NO_PAGADA` si la reserva todavía no está pagada." }],

  // Ventas (registro manual en mostrador)
  ["get", "/ventas", "Listar ventas", ["admin"], { tag: "Ventas", list: true }],
  ["get", "/ventas/{id}", "Ver venta", ["admin"], { tag: "Ventas", params: [idParam()] }],
  ["post", "/ventas", "Registrar venta de una reserva (chofer: solo de viajes asignados a él)", ["admin", "mostrador", "chofer"], { tag: "Ventas", body: "Venta", created: true }],

  // Pasajeros
  ["get", "/pasajeros/{id}", "Ver pasajero", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Reservas", params: [idParam()] }],
  ["put", "/pasajeros/{id}", "Actualizar datos del pasajero", ["admin", "empresa", "mostrador", "cliente"], { tag: "Reservas", params: [idParam()], body: "Pasajero", desc: "400 `PASAJERO_YA_EN_VIAJE` si el nuevo DNI ya tiene lugar en ese viaje." }],
  ["delete", "/pasajeros/{id}", "Quitar pasajero de la reserva (libera su asiento)", ["admin", "empresa", "mostrador", "cliente"], { tag: "Reservas", params: [idParam()] }],

  // Pagos
  ["post", "/pagos/webhook", "Webhook de Mercado Pago (valida x-signature)", null, { tag: "Pagos" }],
  ["get", "/pagos", "Pagos online y cobros de mostrador (con resumen y totales por día)", ["admin", "empresa"], { tag: "Pagos", list: true, empresaFilter: true, query: ["desde", "hasta", "estado", "tipo"], desc: "`desde`/`hasta`: AAAA-MM-DD (días en horario de Argentina). `estado`: aprobado, pendiente, rechazado o cancelado. `tipo`: mercadopago o mostrador. Además de `data` y `meta`, la respuesta trae `resumen` (cobrado, comisión, neto, cantidades por estado y por tipo) y `porDia` (cobrado por día). La empresa ve solo lo suyo." }],
  ["get", "/pagos/metricas", "Métricas de comisiones de la plataforma", ["admin"], { tag: "Pagos" }],
  ["get", "/pagos/oauth/callback", "Retorno del OAuth de Mercado Pago (redirige a la web con ?mp=vinculado|cancelado|error|estado-invalido)", null, { tag: "Mercado Pago", query: ["code", "state"] }],

  // Ubicaciones
  ["get", "/ubicaciones/provincias", "Provincias", null, { tag: "Ubicaciones" }],
  ["get", "/ubicaciones/provincias/{id}", "Provincia", null, { tag: "Ubicaciones", params: [idParam()] }],
  ["get", "/ubicaciones/localidades", "Localidades", null, { tag: "Ubicaciones" }],
  ["get", "/ubicaciones/localidades/{id}", "Localidad", null, { tag: "Ubicaciones", params: [idParam()] }],
  ["get", "/geo/buscar", "Sugerencias de direcciones mientras se escribe (OpenStreetMap)", ["admin", "cliente", "empresa", "mostrador", "chofer"], { tag: "Ubicaciones", query: ["q", "cerca"], desc: "`q`: al menos 3 letras. `cerca`: nombre de la localidad para priorizar resultados. Devuelve `[{ direccion, detalle, localidad, lat, lng }]`. 503 si el servicio de mapas no responde." }],
  ["get", "/geo/reverse", "Dirección de un punto elegido en el mapa", ["admin", "cliente", "empresa", "mostrador", "chofer"], { tag: "Ubicaciones", query: ["lat", "lng"] }],
  ["get", "/geo/localidad", "Centro de una localidad (para abrir el mapa ahí)", ["admin", "cliente", "empresa", "mostrador", "chofer"], { tag: "Ubicaciones", query: ["nombre"] }],

  // Notificaciones (siempre las del usuario de la sesión)
  ["get", "/notificaciones", "Mis notificaciones, las más nuevas primero", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Notificaciones", list: true, desc: "Cada una: `{ id, tipo, titulo, mensaje, reservaId, datos, leida, createdAt }`. Tipos: `reserva_creada`, `viaje_manana`, `pago_pendiente`." }],
  ["patch", "/notificaciones", "Marcar todas como leídas (o no leídas)", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Notificaciones", body: "MarcarLeida" }],
  ["get", "/notificaciones/no-leidas", "Cantidad de notificaciones sin leer", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Notificaciones", desc: "Devuelve `{ cantidad }`." }],
  ["patch", "/notificaciones/{id}", "Marcar una notificación como leída (o no leída)", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Notificaciones", params: [idParam()], body: "MarcarLeida", desc: "404 si no existe o es de otro usuario." }],
  ["get", "/notificaciones/clave-web", "Clave pública VAPID para suscribir el navegador (Web Push)", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Notificaciones", desc: "Devuelve `{ clavePublica }`. 503 si las notificaciones web no están configuradas en el servidor." }],
  ["post", "/notificaciones/dispositivos", "Registrar este teléfono o navegador para recibir notificaciones push", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Notificaciones", body: "DispositivoPush", created: true, desc: "Teléfono: `{ token, plataforma: android|ios }` (token de Expo). Navegador: `{ plataforma: \"web\", suscripcion }` (la de `PushManager.subscribe`; solo servicios de push de Google, Mozilla, Apple y Microsoft). Si el token era de otra cuenta, pasa a la de la sesión. Máximo 10 teléfonos por cuenta (se quitan los que hace más tiempo no se usan)." }],
  ["delete", "/notificaciones/dispositivos", "Dejar de recibir push en este teléfono", ["admin", "empresa", "mostrador", "chofer", "cliente"], { tag: "Notificaciones", body: "TokenPush", desc: "Llamar al cerrar sesión, antes de borrar la sesión. En la web, `token` es el `endpoint` de la suscripción." }],
];

const str = (extra = {}) => ({ type: "string", ...extra });
const int = (extra = {}) => ({ type: "integer", ...extra });
const password = str({ minLength: 8, maxLength: 64, description: "Mayúscula, minúscula, número y símbolo" });

const schemas = {
  Error: {
    type: "object",
    properties: {
      success: { type: "boolean", example: false },
      message: str({ example: "El usuario es requerido." }),
      code: str({ example: "VALIDATION_ERROR" }),
      errors: {
        type: "array",
        items: { type: "object", properties: { field: str(), msg: str(), location: str() } },
      },
    },
  },
  Meta: { type: "object", properties: { page: int(), limit: int(), total: int(), totalPages: int() } },
  Login: { type: "object", required: ["usuario", "contrasenia"], properties: { usuario: str({ description: "Usuario o email" }), contrasenia: str() } },
  Email: { type: "object", required: ["email"], properties: { email: str({ format: "email" }) } },
  ResetContrasenia: { type: "object", required: ["nuevaContrasenia"], properties: { nuevaContrasenia: password } },
  CambioContrasenia: { type: "object", required: ["contraseniaActual", "nuevaContrasenia"], properties: { contraseniaActual: str(), nuevaContrasenia: password } },
  Registro: {
    type: "object",
    required: ["nombre", "apellido", "dni", "telefono", "email", "usuario", "contrasenia", "aceptaTerminos"],
    properties: {
      nombre: str({ maxLength: 60 }), apellido: str({ maxLength: 60 }), dni: int({ maximum: 99999999 }),
      telefono: str({ pattern: "^\\d{10,13}$" }), email: str({ format: "email" }),
      usuario: str({ minLength: 4, maxLength: 25 }), contrasenia: password,
      aceptaTerminos: { type: "boolean", enum: [true], description: "Aceptación de los términos y la política de privacidad (se guarda versión y fecha)" },
    },
  },
  EliminarCuenta: {
    type: "object",
    required: ["contrasenia"],
    properties: { contrasenia: { type: "string", maxLength: 128, description: "Contraseña actual, para confirmar" } },
  },
  UsuarioUpdate: {
    type: "object",
    properties: {
      nombre: str({ maxLength: 60 }), apellido: str({ maxLength: 60 }), dni: int(),
      telefono: str({ pattern: "^\\d{10,13}$" }), email: str({ format: "email" }), usuario: str({ minLength: 4, maxLength: 25 }),
    },
  },
  Empleado: {
    type: "object",
    required: ["nombre", "apellido", "dni", "email", "perfilId", "contrasenia"],
    properties: {
      nombre: str(), apellido: str(), dni: int(), email: str({ format: "email" }),
      telefono: str(), usuario: str({ description: "Opcional; se genera si falta" }),
      perfilId: int({ enum: [3, 4], description: "3 = mostrador, 4 = chofer" }), contrasenia: password,
    },
  },
  Empresa: {
    type: "object",
    required: ["nombre", "direccion", "cuit", "telefono", "email", "localidadId"],
    properties: { nombre: str(), direccion: str(), cuit: str({ pattern: "^\\d{1,11}$" }), telefono: str(), email: str({ format: "email" }), localidadId: int() },
  },
  EmpresaUpdate: { type: "object", properties: { nombre: str(), direccion: str(), telefono: str(), email: str({ format: "email" }) } },
  CambioPerfil: { type: "object", required: ["perfilId"], properties: { perfilId: { type: "integer", enum: [2, 3, 4, 5], description: "2 cliente · 3 mostrador · 4 chofer · 5 empresa" } } },
  AsignarDueno: { type: "object", required: ["usuarioId"], properties: { usuarioId: int() } },
  MarcarLeida: { type: "object", required: ["leida"], properties: { leida: { type: "boolean", example: true } } },
  TokenPush: { type: "object", required: ["token"], properties: { token: str({ maxLength: 2048, description: "Token de Expo o, en la web, el endpoint de la suscripción", example: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]" }) } },
  DispositivoPush: {
    type: "object",
    required: ["plataforma"],
    properties: {
      suscripcion: {
        type: "object",
        description: "Solo web",
        properties: {
          endpoint: str({ format: "uri" }),
          keys: { type: "object", properties: { p256dh: str(), auth: str() } },
        },
      },
      token: str({ maxLength: 255, pattern: "^Expo(nent)?PushToken\\[[A-Za-z0-9_-]+\\]$", example: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]", description: "Solo teléfonos (token de Expo)" }),
      plataforma: str({ enum: ["android", "ios", "web"] }),
    },
  },
  Comision: { type: "object", required: ["comisionPorcentaje"], properties: { comisionPorcentaje: { type: "number", minimum: 0, maximum: 100 } } },
  VincularMP: {
    type: "object",
    description: "Enviar `code` (OAuth) o `accessToken`.",
    properties: { code: str(), redirectUri: str({ format: "uri" }), accessToken: str({ pattern: "^(APP_USR|TEST)-" }), publicKey: str(), userId: str() },
  },
  Transporte: {
    type: "object",
    required: ["nombre", "patente", "marca", "cantLugares"],
    properties: { nombre: str(), patente: str({ pattern: "^[A-Z]{2}\\d{3}[A-Z]{2}$" }), marca: str(), cantLugares: int({ minimum: 10 }) },
  },
  TransporteUpdate: { type: "object", required: ["nombre", "cantLugares"], properties: { nombre: str(), cantLugares: int({ minimum: 10 }) } },
  Viaje: {
    type: "object",
    required: ["origenLocalidad", "destinoLocalidad", "fechaViaje", "horarioSalida", "precio", "medioTransporteId", "usuarioEmpresaId"],
    properties: {
      origenLocalidad: str({ maxLength: 100 }), destinoLocalidad: str({ maxLength: 100 }),
      fechaViaje: str({ format: "date" }), horarioSalida: str({ pattern: "^\\d{2}:\\d{2}(:\\d{2})?$", example: "08:30" }),
      precio: { type: "number", minimum: 0 }, medioTransporteId: int(),
      usuarioEmpresaId: int({ description: "ID de la asociación chofer-empresa (ver /empresas/{id}/choferes)" }),
    },
  },
  Pasajero: {
    type: "object",
    required: ["nombre", "apellido", "dni", "ubicacionOrigen", "ubicacionDestino"],
    properties: {
      nombre: str({ maxLength: 60 }), apellido: str({ maxLength: 60 }), dni: int({ maximum: 99999999 }),
      ubicacionOrigen: str({ maxLength: 150 }), ubicacionDestino: str({ maxLength: 150 }),
      numeroAsiento: int({ minimum: 1, description: "Opcional: si falta se asigna el primero libre" }),
      origenLat: { type: "number", minimum: -90, maximum: 90, description: "Opcional: punto de subida elegido (sugerencia o mapa)" },
      origenLng: { type: "number", minimum: -180, maximum: 180 },
      destinoLat: { type: "number", minimum: -90, maximum: 90, description: "Opcional: punto de bajada" },
      destinoLng: { type: "number", minimum: -180, maximum: 180 },
    },
  },
  Venta: {
    type: "object",
    description: "Pasajes, subtotal, fecha y hora los calcula el servidor. 409 si la reserva ya tiene venta o pago aprobado.",
    required: ["reservaId", "formaPago"],
    properties: {
      reservaId: { type: "integer", minimum: 1 },
      formaPago: { type: "string", maxLength: 50, example: "efectivo" },
      descuento: { type: "number", minimum: 0 },
    },
  },

  Reserva: {
    type: "object",
    required: ["viajesId", "personas"],
    properties: {
      viajesId: int(),
      usuariosId: int({ description: "Solo admin/mostrador; para clientes se toma del token" }),
      personas: { type: "array", minItems: 1, maxItems: 60, items: ref("Pasajero") },
      idempotencyKey: str({ maxLength: 100, description: "Reenviar la misma clave no duplica la reserva" }),
    },
  },
};

const errorResponse = (description) => ({ description, content: { "application/json": { schema: ref("Error") } } });

const paths = {};
for (const [method, path, summary, roles, o = {}] of E) {
  const op = {
    tags: [o.tag],
    summary,
    description: [o.desc, roles ? `**Perfiles:** ${roles.map((r) => ROLES[r]).join(", ")}` : "**Público**"].filter(Boolean).join("\n\n"),
    parameters: [
      ...(o.params || []),
      ...(o.query || []).map((name) => ({ name, in: "query", schema: { type: "string" } })),
      ...(o.empresaFilter ? [
        { name: "empresaId", in: "query", schema: { type: "integer", minimum: 1 }, description: "Solo admin: limita el listado a una empresa. Para el resto se ignora." },
      ] : []),
      ...(o.list ? [
        { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
        { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
      ] : []),
    ],
    responses: {
      [o.created ? 201 : 200]: {
        description: "OK",
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                success: { type: "boolean", example: true },
                message: str(),
                data: o.list ? { type: "array", items: { type: "object" } } : { type: "object" },
                ...(o.list ? { meta: ref("Meta") } : {}),
              },
            },
          },
        },
      },
      400: errorResponse("Datos inválidos"),
      ...(roles ? { 401: errorResponse("Sin token o token vencido"), 403: errorResponse("Sin permiso sobre el recurso") } : {}),
    },
  };
  if (roles) op.security = [{ bearerAuth: [] }, { cookieAuth: [] }];
  if (o.body) op.requestBody = { required: true, content: { "application/json": { schema: ref(o.body) } } };
  if (o.params?.some((p) => p.in === "path" && p.name !== "token")) op.responses[404] = errorResponse("No encontrado");
  paths[path] = { ...(paths[path] || {}), [method]: op };
}

module.exports = {
  openapi: "3.0.3",
  info: {
    title: "V&V Reservas API",
    version: "1.0.0",
    description: [
      "API de reservas de minibuses.",
      "",
      "- Requests y responses en JSON. Las respuestas usan camelCase; el body acepta camelCase o snake_case.",
      "- Autenticación: `Authorization: Bearer <token>` o cookie httpOnly `vyv_session` (login con `X-Session-Auth: cookie`).",
      "- Listados paginados con `?page` y `?limit` (máx. 100).",
      "- Las rutas sin `/v1` están obsoletas (ver /api-docs/legacy).",
    ].join("\n"),
  },
  servers: [{ url: "/api/v1" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      cookieAuth: { type: "apiKey", in: "cookie", name: "vyv_session" },
    },
    schemas,
  },
  paths,
};
