# Migración de la web y la app al backend nuevo

Qué tienen que cambiar `front/web-app` (web) y `front/reservaAPP` (app móvil) para seguir funcionando con el backend de la rama `fix/seguridad-critica`, y qué estaban haciendo mal.

Documentación interactiva de la API: `GET /api-docs` (v1). La de las rutas viejas está en `/api-docs/legacy` y el JSON de v1 en `/api-docs.json`.

---

## 1. Resumen

| Prioridad | Qué | Web | App |
|---|---|---|---|
| 🔴 Rompe ya | Login devuelve **403 `EMAIL_NOT_VERIFIED`** a quien no verificó el email | Sí | Sí |
| 🔴 Rompe ya | Alta de empleado exige **contraseña fuerte** (ya corregido en la web) | ✅ | Sí |
| 🔴 Rompe ya | `GET /usuarios` es solo admin. El resto recibe 403 | Revisar | Sí |
| 🔴 Rompe ya | Pagos simulados apagados en producción. Hace falta Mercado Pago real | Sí | Sí |
| 🔴 Rompe ya | La app llama a **endpoints que no existen** (404) | — | Sí |
| 🔴 Rompe ya | Reportes: nuevas rutas y nueva forma de respuesta | — | Sí |
| 🟠 Planificar | Las rutas viejas siguen andando pero están **obsoletas** (header `Deprecation`). Migrar a `/api/v1` | Sí | Sí |
| 🟠 Planificar | Guardar la sesión en cookie httpOnly en vez de `localStorage` | Sí | — |
| 🟡 Limpieza | Quitar los "fallbacks" que llaman a otros endpoints si uno falla | Sí | — |

---

## 2. Cambios de contrato (valen para rutas viejas y v1)

### 2.1 Verificación de email en el login

Un usuario con `verificado = false` ya no puede iniciar sesión:

```json
HTTP 403
{ "success": false, "code": "EMAIL_NOT_VERIFIED",
  "message": "Tenés que verificar tu email antes de iniciar sesión. ..." }
```

**Qué hacer en el front:**
- Si llega `code === "EMAIL_NOT_VERIFIED"`, mostrar el mensaje y un botón **"Reenviar email"**.
- Ese botón llama a `POST /api/v1/auth/reenviar-verificacion` con `{ "email": "..." }`.
  - Siempre responde 200, aunque el email no exista.
  - Tiene un límite de 5 pedidos cada 15 minutos (429 si se pasa).
- Mostrar `message` y basar la lógica en `code`, no en el texto.

El backend puede apagar esta exigencia con `REQUIRE_EMAIL_VERIFICATION=false`, mientras los clientes viejos verifican su cuenta.

### 2.2 Recuperar contraseña

- `POST /recuperar-contrasenia` responde **siempre 200**, aunque el email no exista, para no revelar qué emails están registrados.
  - El front tiene que mostrar "Si el email existe, te enviamos un enlace", no "Email no encontrado".
- La nueva contraseña (`nuevaContrasenia`) y la de alta exigen:
  - entre 8 y 64 caracteres;
  - al menos una mayúscula, una minúscula, un número y un símbolo.
- Conviene validar lo mismo en el formulario para avisar antes de enviar.

### 2.3 Formato de errores (unificado)

```json
HTTP 400
{
  "success": false,
  "message": "Datos inválidos",
  "code": "VALIDATION_ERROR",
  "errors":  [{ "field": "email", "path": "email", "msg": "El email no es válido.", "location": "body" }],
  "errores": [ ...igual que errors... ]
}
```

- Leer **`errors`**. `errores` es un alias temporal y **se va a eliminar**.
- Leer **`message`**. Hay pantallas que leen `mensaje`, que **no existe** en ninguna respuesta.
- Códigos de estado:

| Estado | Significado |
|---|---|
| 400 | Datos inválidos |
| 401 | Sin sesión o token vencido. Mandar al login |
| 403 | Sin permiso (o email no verificado) |
| 404 | No existe |
| 409 | Conflicto, con `code`. Ver la tabla de abajo |
| 429 | Demasiados intentos |
| 5xx | Error del servidor. En producción el mensaje es genérico |

- Valores de `code` en los 409:

| `code` | Cuándo |
|---|---|
| `DUPLICATE` | Ya existe (por ejemplo un email repetido) |
| `PAGO_YA_APROBADO` | La reserva ya tiene un pago aprobado |
| `CAPACITY_BELOW_OCCUPIED` | Se quiso bajar la capacidad de un transporte por debajo de los asientos ya vendidos |

### 2.4 Los datos de más se ignoran

El backend acepta solo los campos de cada recurso. No hace falta (y no sirve) mandar:
- `perfil_id` al editar un usuario;
- `verificado`, `eliminado` o los tokens;
- `usuarios_id` al reservar: un cliente siempre reserva a su nombre;
- `empresa_id` al crear un viaje o un transporte: sale del token.

### 2.5 Control de acceso por empresa

- El personal (dueño, mostrador, chofer) solo ve y modifica datos de **su** empresa. Pedir otra devuelve 403.
- Un cliente solo ve **sus** reservas, pasajeros y pagos.
- El mapa de asientos (`/viajes/:id/asientos`) ya **no** incluye los datos de los pasajeros para los clientes: solo dice qué asientos están ocupados.
- `GET /usuarios` (listar todos) es solo para admin. Para el personal de una empresa usar `GET /api/v1/empresas/:id/usuarios` o `/empresas/:id/choferes`.

### 2.6 Montos

`precio`, `monto` y `comision_porcentaje` vuelven como **número** (por ejemplo `1500.5`), no como string. Sacar los `parseFloat` defensivos no es obligatorio, pero ya no hace falta.

### 2.7 Pagos

- En producción **no hay pagos simulados**. Toda reserva se paga con Mercado Pago real y la empresa tiene que tener su cuenta vinculada.
- Si la reserva ya está paga, iniciar otro pago devuelve **409 `PAGO_YA_APROBADO`**: mostrar "ya está paga" en vez de un error genérico.
- El estado final del pago lo confirma el webhook. Después de volver de Mercado Pago, consultar `GET /api/v1/reservas/:id/estado-pago` en vez de suponer que se aprobó.

---

## 3. API v1 (`/api/v1`): a dónde migrar

Las rutas viejas (`/api/usuarios`, `/api/reserva`, …) **siguen funcionando** pero responden con `Deprecation: true`. Las nuevas siguen las convenciones REST:
- recursos en plural;
- sub-recursos en vez de verbos en la URL;
- `PUT`/`PATCH` para modificar;
- paginación.

### 3.1 Paginación (solo v1)

Los listados de v1 **siempre** paginan. Por defecto `limit=20`; el máximo es 100.

```
GET /api/v1/viajes/disponibles?page=2&limit=20
{ "success": true, "data": [...], "meta": { "page": 2, "limit": 20, "total": 57, "totalPages": 3 } }
```

`data` sigue siendo un array. Las pantallas que muestran "todo" tienen que paginar o pedir `limit=100`.

En las rutas viejas solo se pagina si se manda `?page` o `?limit`.

### 3.2 camelCase en el body

v1 acepta `usuarioId`, `empresaId`, `reservaId`, `viajesId`, `comisionPorcentaje`, etc., además de la forma con guion bajo.

### 3.3 Tabla de equivalencias

Prefijo viejo `/api`, prefijo nuevo `/api/v1`.

**Auth**

| Antes | Ahora (v1) |
|---|---|
| `POST /auth/login`, `/auth/logout`, `GET /auth/me` | igual |
| — | `POST /auth/reenviar-verificacion` |
| `POST /auth/recuperar-contrasenia`, `/auth/resetear-contrasenia/:token` | igual |

**Usuarios**

| Antes | Ahora (v1) |
|---|---|
| `POST /usuarios` (registro) | `POST /usuarios` |
| `GET /usuarios/:id` | `GET /usuarios/:id` |
| `PUT /usuarios/:id` | `PATCH /usuarios/:id` (también acepta PUT) |
| `DELETE /usuarios/:id` | `DELETE /usuarios/:id` |
| `PUT /usuarios/contrasenia/:id` | `PUT /usuarios/:id/contrasenia` |
| `POST /usuarios/registrar-empleado` | `POST /empresas/:id/empleados` |
| `GET /usuarios/choferes/asociados` | `GET /empresas/:id/choferes` (con el `empresa_id` del usuario) |
| `GET /usuarios/choferes/empresa/:id` | `GET /empresas/:id/choferes` |

**Empresas**

| Antes | Ahora (v1) |
|---|---|
| `GET/POST /empresa`, `GET/PUT/DELETE /empresa/:id` | `/empresas`, `/empresas/:id` (también acepta PATCH) |
| `PUT /empresa/:id/asignar-dueno` | `PUT /empresas/:id/dueno` |
| `GET /usuario-empresa/empresa/:id/usuarios` | `GET /empresas/:id/usuarios` |
| `GET /usuario-empresa/usuario/:id` | `GET /usuarios/:id/empresa` |
| `POST /usuario-empresa/asociar/:id/:empresaId` | `PUT /empresas/:empresaId/usuarios/:id` |
| `DELETE /usuario-empresa/desasociar/:id` | `DELETE /empresas/:empresaId/usuarios/:id` |

**Transportes**

| Antes | Ahora (v1) |
|---|---|
| `GET/POST /medio-transporte`, `GET/PUT/DELETE /medio-transporte/:id` | `/transportes`, `/transportes/:id` |
| `GET /medio-transporte/empresa/:id` | `GET /empresas/:id/transportes` |
| `GET /medio-transporte/:id/viajes` | `GET /transportes/:id/viajes` |
| `GET /medio-transporte/:id/sin-reservas` | `GET /transportes/:id/estado` |

**Viajes**

| Antes | Ahora (v1) |
|---|---|
| `GET /viajes`, `GET /viajes/disponibles` | igual |
| `GET /viajes/:id`, `POST /viajes`, `PUT/DELETE /viajes/:id` | igual |
| `GET /viajes/empresa/:id` | `GET /empresas/:id/viajes` |
| `GET /viajes/chofer/:id` | `GET /usuarios/:id/viajes` |
| `GET /viajes/:id/asientos`, `/viajes/asientos/:id`, `/viajes/obtenerAsientosOcupados/:id` | `GET /viajes/:id/asientos` |
| `GET /reserva/viaje/:id/pasajeros`, `/reserva/listarPasajeroPorViaje/:id` | `GET /viajes/:id/pasajeros` |

**Reservas y pasajeros**

| Antes | Ahora (v1) |
|---|---|
| `GET /reserva`, `GET /reserva/usuario` | `GET /reservas` (el cliente ve solo las suyas) |
| `POST /reserva`, `POST /reserva/crearReserva` | `POST /reservas` |
| `GET /reserva/:id` | `GET /reservas/:id` |
| `DELETE /reserva/:id`, `PUT /reserva/eliminarReserva/:id` | `DELETE /reservas/:id` |
| `GET /reserva/empresa/:id`, `/reserva/obtenerReservasPorEmpresa/:id` | `GET /empresas/:id/reservas` |
| `GET /reserva/:id/pasajeros`, `/reserva/listarPasajerosPorReserva/:id` | `GET /reservas/:id/pasajeros` |
| `GET /reserva/listarPasajeroPorId/:id` | `GET /pasajeros/:id` |
| `PUT /reserva/:id`, `PUT /reserva/actualizarReserva/:id` (**el id era de pasajero**) | `PUT /pasajeros/:id` |
| `DELETE /reserva/pasajero/:id`, `PUT /reserva/eliminarPasajero/:id` | `DELETE /pasajeros/:id` |

**Pagos**

| Antes | Ahora (v1) |
|---|---|
| `POST /pagos/crear-preferencia` `{reserva_id}` | `POST /reservas/:id/pagos` (sin body) |
| `POST /pagos/reintentar/:reservaId` | `POST /reservas/:id/pagos` |
| `GET /pagos/estado/:reservaId` | `GET /reservas/:id/estado-pago` |
| `GET /pagos/reserva/:reservaId` | `GET /reservas/:id/pagos` |
| `GET /pagos/metricas-comisiones` | `GET /pagos/metricas` |
| `PUT /pagos/comision-empresa/:empresaId` | `PUT /empresas/:id/comision` |
| `GET /pagos/oauth/url/:empresaId` | `GET /empresas/:id/mercado-pago/oauth-url` |
| `POST /pagos/oauth/vincular/:empresaId` | `PUT /empresas/:id/mercado-pago` |
| `DELETE /pagos/oauth/desvincular/:empresaId` | `DELETE /empresas/:id/mercado-pago` |

**Ventas**

| Antes | Ahora (v1) |
|---|---|
| `GET /ventas`, `GET /ventas/:id`, `POST /ventas` | igual |
| `GET /ventas/detalle-general/:reservaId` | `GET /reservas/:id/venta` |
| `GET /ventas/existe/reserva/:id` | `GET /reservas/:id/venta` (404 = no tiene venta) |

**Reportes** (la respuesta cambió también en las rutas viejas: ahora se calculan con **pagos aprobados**)

| Antes | Ahora (v1) | Respuesta |
|---|---|---|
| `GET /reportes/empresa/:id/top-clientes` | `GET /empresas/:id/reportes/top-clientes` | `[{ usuario, cantidadReservas, totalGastado }]` |
| `GET /reportes/empresa/:id/ganancia-total` | `GET /empresas/:id/reportes/ganancia-total` | `{ empresaId, cantidadPagos, totalRecaudado, totalComision, totalGanancia }` |
| `GET /reportes/empresa/:id/ganancia-viajes` | `GET /empresas/:id/reportes/ganancia-por-viaje` | `[{ viaje, cantidadPagos, totalRecaudado, totalGanancia }]` |
| `GET /reportes/empresa/:id/reservas-sin-venta` | `GET /empresas/:id/reportes/reservas-sin-pago` | reservas de viajes ya pasados sin pago aprobado |

**Ubicaciones**

| Antes | Ahora (v1) |
|---|---|
| `GET /ubicacion/provincias[/:id]`, `/ubicacion/localidades[/:id]` | `GET /ubicaciones/provincias[/:id]`, `/ubicaciones/localidades[/:id]` |

---

## 4. Web (`front/web-app`): qué estaba mal y qué cambiar

1. **El JWT se guarda en `localStorage`.**
   - Dónde: `src/services/api.js:31` y `src/context/AuthContext.jsx`.
   - Problema: cualquier XSS lo puede robar.
   - El backend ya soporta sesión en cookie httpOnly:
     - mandar `X-Session-Auth: cookie` en el login;
     - usar `withCredentials: true`, que ya está;
     - dejar de guardar `token`;
     - para saber si hay sesión, llamar a `GET /auth/me`.
   - La cookie se manda a todo `/api`, incluido `/api/v1`.
   - En producción `CORS_ORIGIN` tiene que incluir el dominio exacto de la web.
2. **Fallback de `asignarDueno`** (`src/services/api.js:92-106`).
   - Si la ruta da 404, la web asocia al usuario y hace `PUT /usuarios/:id { perfil_id: 5 }`.
   - Ahora el backend **ignora** `perfil_id` (nadie puede cambiarse el perfil por esa vía), así que el fallback "funciona" sin hacer nada.
   - Borrarlo y usar solo `PUT /empresas/:id/dueno { usuarioId }`.
3. **Fallback de comisión** (`src/services/api.js:133-140`).
   - Si falla `/pagos/comision-empresa`, la web hace `PUT /empresa/:id { comision_porcentaje }`, que **ya no** cambia la comisión.
   - Borrarlo y usar `PUT /empresas/:id/comision { comisionPorcentaje }`.
4. **Empresa del usuario adivinada.**
   - En varios lugares se usa `user.id_empresa || user.idEmpresa || ... || user.id`.
   - El último recurso (`user.id`) es **el id del usuario, no de la empresa**: puede pedir los datos de otra empresa (ahora da 403) o mostrar vacío.
   - Usar solo `user.empresa_id`, que viene en `/auth/me` y en el login. Si no está, la empresa no está asociada: mostrar un aviso.
5. **Listar usuarios para buscar choferes o personal.**
   - `GET /usuarios` ahora es solo admin.
   - Para el dueño o el mostrador, usar `/empresas/:id/usuarios` y `/empresas/:id/choferes`.
6. **Alta de empleado sin contraseña.**
   - Ya corregido en `DashboardPage.jsx`: el campo es obligatorio.
   - Falta mostrar los requisitos de la contraseña (ver 2.2).
7. **Errores.**
   - Mostrar `errors[].msg` por campo y `message` general.
   - Contemplar 403 `EMAIL_NOT_VERIFIED`, 409 `PAGO_YA_APROBADO` y 429.
8. **Pagos simulados.** Quitar cualquier botón o flujo que dependa de que el pago se apruebe solo.

## 5. App móvil (`front/reservaAPP`): qué estaba mal y qué cambiar

1. **Endpoints que no existen** (dan 404 desde antes de estos cambios). Reemplazar según la tabla 3.3:

   | Llamada actual | Qué usar (v1) |
   |---|---|
   | `/usuarios/obtenerUsuarioId/:id` | `GET /usuarios/:id` |
   | `/usuarios/actualizarUsuario/:id` | `PATCH /usuarios/:id` |
   | `/usuarios/actualizarPerfil/:id` | `PATCH /usuarios/:id` |
   | `/usuarios/actualizarContrasenia/:id` | `PUT /usuarios/:id/contrasenia` |
   | `/usuarios/eliminarUsuario/:id` | `DELETE /usuarios/:id` |
   | `/usuarios/obtenerUsuarioChoferPorEmpresa/:id` | `GET /empresas/:id/choferes` |
   | `/usuarioEmpresa/...` (el prefijo real es `/usuario-empresa`) | ver la tabla de empresas |
   | `/viajes/obtenerViajesPorEmpresa/:id` | `GET /empresas/:id/viajes` |
   | `/viajes/obtenerViajesPorChofer/:id` | `GET /usuarios/:id/viajes` |
   | `/viajes/actualizarViaje/:id` | `PUT /viajes/:id` |
   | `/viajes/eliminarViaje/:id` | `DELETE /viajes/:id` |
   | `/ventas/obtenerVentaDetalleGeneral/:id` | `GET /reservas/:id/venta` |
   | `/ventas/existeReservaVenta/:id` | `GET /reservas/:id/venta` |
   | `/ventas/existePasajeroVenta/:id` | `GET /pasajeros/:id` + `GET /reservas/:reservaId/venta` |
   | `/ubicacion/obtenerProvinciasId/:id` | `GET /ubicaciones/provincias/:id` |
   | `/ubicacion/obtenerLocalidadesId/:id` | `GET /ubicaciones/localidades/:id` |
   | `/reportes/obtenerGananciaTotalPorEmpresa/:id` | `GET /empresas/:id/reportes/ganancia-total` |
   | `/reportes/obtenerGananciasPorViajePorEmpresa/:id` | `GET /empresas/:id/reportes/ganancia-por-viaje` |
   | `/reportes/obtenerUsuariosConReservasSinVenta/:id` | `GET /empresas/:id/reportes/reservas-sin-pago` |
   | `/reportes/obtenerPasajerosPorViaje/:id` | `GET /viajes/:id/pasajeros` |
   | `/reportes/obtenerPasajerosPorEmpresa/:id`, `obtenerViajesMasReservadosPorEmpresa`, `obtenerViajesPorTransporteDeEmpresa` | No existen en el backend. Armarlos con `/empresas/:id/reservas`, `/empresas/:id/viajes` y `/transportes/:id/viajes`, o pedir un endpoint nuevo |

2. **`environment/config.ts` tiene el entorno y una IP de red local fijos.**
   - Hoy hay `const ENV = 'production'` y `http://192.168.1.106:3000`: hay que comentar o descomentar a mano y es fácil publicar con el entorno equivocado.
   - Usar variables de Expo:
     - `EXPO_PUBLIC_API_URL` en `.env` / `eas.json`;
     - leerla con `process.env.EXPO_PUBLIC_API_URL`.
3. **`PUT /reserva/:id` con el id de un pasajero.**
   - La pantalla "modificar pasajero" manda el id del **pasajero** a una ruta de **reserva**.
   - Usar `PUT /pasajeros/:id`, con todos los campos `nombre`, `apellido`, `dni`, `ubicacionOrigen`, `ubicacionDestino` (los 5 obligatorios).
4. **`usuarios_id` enviado desde el cliente al reservar.**
   - Se ignora para los clientes, porque se toma del token. Dejar de mandarlo.
   - Solo el mostrador o el admin pueden reservar a nombre de otro.
5. **Leer `mensaje`.** La API responde `message`. Cambiar todos los `response.data.mensaje`.
6. **`user.id` como id de empresa.** El mismo problema que en la web (punto 4.4): usar `user.empresa_id`.
7. **Login sin verificar.** Agregar la pantalla o botón "Reenviar verificación" (ver 2.1).
8. **Token.**
   - En la app el `Authorization: Bearer` es correcto, porque no hay cookies.
   - Hoy se guarda en `AsyncStorage`, que no está cifrado. Pasarlo a `expo-secure-store`.
9. **Paginación.**
   - Al pasar a v1, los listados devuelven 20 elementos por defecto.
   - Usar `meta.totalPages` para un scroll infinito, o pedir `limit=100`.
