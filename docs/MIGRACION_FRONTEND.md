# API v1: migración del backend, la web y la app

La API vieja (`/api/usuarios`, `/api/reserva`, `/reserva`, …) **se eliminó**. Solo existe `/api/v1`, cuya documentación interactiva está en `GET /api-docs` (el JSON en `/api-docs.json`).

La única ruta vieja que queda es el webhook de Mercado Pago (`POST /api/pagos/webhook` y `GET /api/pagos/ipn`). Se mantiene porque Mercado Pago sigue notificando a la URL grabada en las preferencias ya creadas y en su panel. Las preferencias nuevas ya usan `/api/v1/pagos/webhook`.

---

## 1. Antes de desplegar

1. **Base de datos.**
   - `npm run migrate` falló: Supabase responde `tenant/user … not found`. El proyecto de Supabase está pausado o borrado, o cambiaron las credenciales.
   - Reactivarlo, actualizar `DATABASE_URL` y correr `npm run migrate`, que pasa las columnas de dinero a `NUMERIC`.
2. **Variables de entorno en Render.**
   - `NODE_ENV=production`
   - `FRONTEND_URL`: el dominio exacto de la web en Vercel.
   - `BASE_URL`: la URL pública de la API.
   - `TRUST_PROXY_HOPS=2`, porque la web llega por el rewrite de Vercel. Con 1, todos los usuarios de la web comparten el límite de intentos de login.
   - `MERCADO_PAGO_WEBHOOK_SECRET` y un `MERCADO_PAGO_ACCESS_TOKEN` real.
   - `MERCADO_PAGO_REDIRECT_URI=<BASE_URL>/api/v1/pagos/oauth/callback`. Registrar esa misma URL en la aplicación de Mercado Pago.
   - `REQUIRE_EMAIL_VERIFICATION`: ver el punto 3.
3. **Clientes sin verificar.** Los que se registraron antes y nunca verificaron el email ya no pueden entrar. Hay dos opciones:
   - `REQUIRE_EMAIL_VERIFICATION=false` por un tiempo;
   - o marcarlos como verificados: `UPDATE "Usuarios" SET verificado = true WHERE eliminado = 'no';`
4. **Vercel (web).** Borrar la variable `VITE_API_URL` del proyecto. La web llama a `/api/v1` en su propio dominio y `vercel.json` lo reenvía a Render.
5. **Orden.** Desplegar backend, web y app juntos: las versiones anteriores de la web y la app usaban la API vieja.
6. **Contraseña del admin.** Cambiarla: está en el historial público de git.

---

## 2. Contrato de la API v1

### Errores

```json
{ "success": false, "message": "Datos inválidos", "code": "VALIDATION_ERROR",
  "errors": [{ "field": "email", "path": "email", "msg": "El email no es válido.", "location": "body" }] }
```

Mostrar `errors[i].msg` en cada campo y `message` como mensaje general. Basar la lógica en `code`, nunca en el texto.

| Estado | `code` | Qué hacer |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Marcar los campos |
| 401 | — | Volver al login |
| 403 | `EMAIL_NOT_VERIFIED` | Ofrecer "Reenviar email" (`POST /auth/reenviar-verificacion`) |
| 403 | — | Sin permiso sobre ese recurso |
| 409 | `PAGO_YA_APROBADO` | La reserva ya está paga |
| 409 | `VENTA_YA_REGISTRADA` | La reserva ya se cobró en mostrador |
| 409 | `CAPACITY_BELOW_OCCUPIED` | La capacidad del transporte quedaría por debajo de lo vendido |
| 409 | `DUPLICATE` | Ya existe (por ejemplo un email o usuario repetido) |
| 429 | — | Demasiados intentos |

### Listados

Siempre paginados: `?page=1&limit=20` (máximo 100). La respuesta trae `data: [...]` y `meta: { page, limit, total, totalPages }`. La web y la app piden `limit=100`; si alguna lista supera los 100 elementos, hay que paginar en pantalla.

### Entrada

- Se acepta camelCase (`reservaId`, `perfilId`, `comisionPorcentaje`) o snake_case.
- Los campos que no corresponden se ignoran:
  - `perfil_id` en `PATCH /usuarios/:id`;
  - `usuarios_id` de un cliente al reservar;
  - `empresa_id` del personal al crear un viaje o un transporte.

### Sesión

- **Web:** cookie httpOnly. El login se hace con el header `X-Session-Auth: cookie` y después todo va con `withCredentials`. El front no guarda ningún token.
- **App:** `Authorization: Bearer <token>`.

---

## 3. Endpoints nuevos o corregidos en esta versión

| Endpoint | Para qué |
|---|---|
| `PUT /usuarios/:id/perfil` | Cambiar perfil. El admin puede asignar cliente, mostrador, chofer o empresa. El dueño de una empresa solo alterna chofer ⇄ mostrador de su personal. Nadie puede crear ni tocar administradores. |
| `GET /viajes/:id/reservas` | Reservas del viaje con cliente, pasajeros y `pagado` |
| `GET /viajes/:id/pasajeros` | Ahora cada pasajero trae `pagado` (pago aprobado o venta en mostrador) |
| `GET /empresas/:id/reportes/viajes-mas-reservados` | Viajes con `cantidadReservas` y `cantidadPasajeros` |
| `GET /empresas/:id/reportes/viajes-por-transporte` | Transportes con sus viajes |
| `GET /empresas/:id/reportes/pasajeros` | Pasajeros de la empresa con su viaje |
| `GET /empresas/:id/reportes/ganancia-por-viaje` | Ahora incluye el transporte |
| `GET /pagos/oauth/callback` | Retorno del OAuth de Mercado Pago. Antes no existía, así que la vinculación automática nunca podía terminar. El `state` va firmado para que nadie pueda vincular su cuenta a una empresa ajena. Redirige a la web con `/dashboard?mp=vinculado`, `cancelado`, `error` o `estado-invalido`. |
| `GET /viajes`, `/reservas`, `/usuarios` con `?empresaId=` | Solo admin: limita el listado a una empresa (para el resto se ignora; un valor inválido da 400). Además los listados del admin ahora traen la empresa: viajes en `MedioTransporte.Empresa`; reservas con `Viaje` (unidad y empresa), `Usuario`, `Pasajeros`, `empresa` y `pagado`; usuarios con `empresa: { id, nombre }`. |
| `GET /pagos` | Admin y dueño de empresa. Une los pagos online (tabla `Pagos`) y los cobros de mostrador (`Ventas` + `DetalleVenta`): no hace falta una tabla de recibos aparte. Filtros: `desde`/`hasta` (AAAA-MM-DD, horario de Argentina), `estado` (aprobado, pendiente, rechazado, cancelado), `tipo` (mercadopago, mostrador) y `empresaId` (solo admin). Además de `data`/`meta` trae `resumen` (cobrado, comisión, neto, por estado y por medio) y `porDia`. Cada movimiento indica `reservaPagada`, para distinguir un intento rechazado de una reserva que sigue sin pagar. |
| `GET /geo/buscar?q=&cerca=` | Sugerencias de direcciones mientras se escribe (Photon/OpenStreetMap, vía backend). `cerca` = localidad del viaje. Devuelve `[{ direccion, detalle, localidad, lat, lng }]`; 503 si el servicio de mapas no responde (la reserva sigue funcionando con texto). |
| `GET /geo/reverse?lat=&lng=` / `GET /geo/localidad?nombre=` | Dirección del punto tocado en el mapa / centro de una localidad para abrir el mapa. |
| `GET /viajes/:id/recorrido` | Admin, empresa, mostrador y chofer de la empresa. Orden de subidas (terminando hacia el destino) y de bajadas, agrupando pasajeros con la misma dirección; trazado por calles, km y minutos, y `enlacesGoogleMaps` para navegar. Con `ORS_API_KEY` el orden lo calcula OpenRouteService; si no, una heurística (`optimizacion: "aproximado"`). Direcciones sin coordenadas se ubican por texto (`aproximado: true`). |
| `POST /reservas` y `PUT /pasajeros/:id` | Cada pasajero acepta `origenLat`, `origenLng`, `destinoLat`, `destinoLng` (opcionales). Editar la dirección sin mandar el punto borra las coordenadas viejas. Requiere la migración `20261209120000-pasajeros-coordenadas`. |
| `POST /ventas` | Ahora recibe `{ reservaId, formaPago, descuento? }`. Pasajes, subtotal, fecha y hora los calcula el servidor. Una reserva no se puede cobrar dos veces. |

Se eliminaron:
- `POST /reservas/:id/pagos/reintentar`: el mismo `POST /reservas/:id/pagos` sirve para reintentar.
- Las consultas "¿existe venta?": se reemplazan por el campo `pagado`.
- El listado de "choferes asociados": se reemplaza por `/empresas/:id/choferes`, o por `/usuarios` para el admin.

---

## 4. Qué se corrigió en la web (`front/web-app`)

- **`services/api.js`**
  - Todas las llamadas van a v1.
  - Se quitaron los "fallbacks" que, si una ruta fallaba, llamaban a otra, por ejemplo `PUT /usuarios/:id {perfil_id:5}`.
  - Se agregó `mensajeDeError()`.
- **Sesión en cookie httpOnly.** Antes el JWT se guardaba en `localStorage`, donde cualquier script inyectado lo podía leer. Ahora no se guarda; al iniciar se consulta `/auth/me` y se borran los datos viejos de `localStorage`.
- **Empresa del usuario.** `normalizeUser` leía `id_empresa`, pero el backend manda `empresa_id`, así que la web nunca sabía la empresa del usuario y terminaba usando `user.id`, que es el id del usuario. Ahora usa `empresa_id`.
- **Login.** Si la cuenta no está verificada, muestra un formulario para reenviar el email.
- **Dashboard.**
  - Alta de empleados en `/empresas/:id/empleados`.
  - Choferes desde `/empresas/:id/choferes`.
  - Aviso del resultado de la vinculación con Mercado Pago.
- **Errores.** Se lee `errors` y `message`; antes se leía `errores` y `mensaje`, que no existen.
- **`vercel.json`** reenvía `/api/*` a Render, así la cookie es de primera parte y Safari no la bloquea. En desarrollo hace lo mismo el proxy de `vite.config.js` (`VITE_PROXY_TARGET`).

**Pendiente en la web:** no hay pantallas para "olvidé mi contraseña" ni para restablecerla. `authService.recuperarContrasenia` y `resetearContrasenia` ya están listos para usarlas.

## 5. Qué se corrigió en la app (`front/reservaAPP`)

- **Servicios reescritos contra v1.** Antes la mayoría de las rutas no existían (por ejemplo `/empresa/obtenerEmpresaId`, `/usuarios/obtenerUsuarioId` o `/medioTransporte/...`) y muchas ni siquiera llevaban el prefijo `/api`, así que esas pantallas siempre daban 404. Además cada llamada tenía un "fallback" a otra ruta inexistente.
- **`environment/config.ts`.** Usa `EXPO_PUBLIC_API_URL` (ver `.env.example`) en lugar de comentar o descomentar a mano una IP local.
- **Perfiles mal mapeados.** La pantalla de usuarios del admin mostraba 2 = Empresa y 5 = Cliente; en el backend es al revés. Además ofrecía convertir a alguien en administrador. Ahora usa los ids correctos y no permite asignar administrador.
- **Modificar pasajero.** Usa `PUT /pasajeros/:id`; antes mandaba el id del pasajero a una ruta de reservas.
- **Reportes.** Se apoyan en los endpoints nuevos y muestran pagos aprobados en lugar de la tabla vieja de ventas.
- **Venta en mostrador.** Exigía un descuento distinto de 0 y no mandaba la cantidad de pasajes. Ahora solo pide la forma de pago.
- **Indicador de pago.** `choferListaPasajeros` y `confirmarReserva` usan `pagado` en vez de hacer un pedido por pasajero (que además el chofer no tenía permitido).
- **Login.** Ofrece reenviar la verificación si la cuenta no está verificada.
- **Errores.** Se lee `message` y `errors` en lugar de `mensaje`, `errores` y `error`.

**Pendiente en la app:**
- Guardar el token con `expo-secure-store` en lugar de `AsyncStorage`, que no está cifrado. Requiere instalar la dependencia.
- `front/reservaAPP/package.json` figura **borrado** en tu copia local. No lo toqué; restauralo con `git checkout -- front/reservaAPP/package.json` si no fue a propósito.
