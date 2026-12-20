import axios from 'axios';

/**
 * Cliente de la API v1 de V&V Reservas.
 *
 * Por defecto llama a `/api/v1` en el MISMO dominio de la web:
 *  - en producción, vercel.json reenvía /api/* al backend de Render;
 *  - en desarrollo, el proxy de vite.config.js hace lo mismo.
 * Así la cookie de sesión (httpOnly) es de primera parte y no hace falta CORS.
 * En desarrollo, VITE_API_URL permite apuntar a otro backend (por ejemplo http://localhost:3000/api/v1).
 *
 * La sesión vive en una cookie httpOnly que pone el backend: el token NUNCA se guarda
 * en el navegador (localStorage es legible por cualquier script inyectado).
 */
// En producción SIEMPRE el mismo dominio (vercel.json reenvía /api a Render): si se llamara
// a Render directo, la cookie de sesión sería de terceros y el navegador no la mandaría.
// VITE_API_URL solo se respeta en desarrollo.
const rawApiUrl = ((import.meta.env.DEV && import.meta.env.VITE_API_URL) || '/api/v1').trim().replace(/\/+$/, '');
// Compatibilidad con la configuración vieja (VITE_API_URL=https://…/api): se agrega /v1.
const API_URL = rawApiUrl.endsWith('/api') ? `${rawApiUrl}/v1` : rawApiUrl;

// Los listados de la API se paginan (20 por defecto, máximo 100).
const TODO = { params: { limit: 100 } };

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || '';
    const isAuthFormEndpoint = [
      '/auth/login',
      '/auth/logout',
      '/auth/me',
      '/auth/recuperar-contrasenia',
      '/auth/resetear-contrasenia',
      '/auth/reenviar-verificacion',
    ].some((endpoint) => url.startsWith(endpoint));

    if (error.response?.status === 401 && !isAuthFormEndpoint && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('vyv:auth-expired'));
    }
    return Promise.reject(error);
  },
);

/** Mensaje de error para mostrar al usuario (primer error de validación o `message`). */
export const mensajeDeError = (error, porDefecto = 'Ocurrió un error') =>
  error?.response?.data?.errors?.[0]?.msg || error?.response?.data?.message || porDefecto;

export const authService = {
  // Con X-Session-Auth: cookie el backend deja la sesión en una cookie httpOnly.
  login: (usuario, contrasenia) => api.post('/auth/login', { usuario, contrasenia }, { headers: { 'X-Session-Auth': 'cookie' } }),
  currentSession: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
  eliminarCuenta: (contrasenia) => api.delete('/auth/cuenta', { data: { contrasenia } }),
  register: (userData) => api.post('/usuarios', userData),
  reenviarVerificacion: (email) => api.post('/auth/reenviar-verificacion', { email }),
  recuperarContrasenia: (email) => api.post('/auth/recuperar-contrasenia', { email }),
  resetearContrasenia: (token, nuevaContrasenia) => api.post(`/auth/resetear-contrasenia/${token}`, { nuevaContrasenia }),
};

export const viajeService = {
  listarTodas: () => api.get('/viajes', TODO),
  listarDisponibles: (origen, destino, fecha) => api.get('/viajes/disponibles', { params: { origen, destino, fecha, limit: 100 } }),
  obtenerLocalidades: () => api.get('/ubicaciones/localidades'),
  obtenerPorId: (id) => api.get(`/viajes/${id}`),
  // Orden de subidas y bajadas con el trazado del recorrido.
  obtenerRecorrido: (id) => api.get(`/viajes/${id}/recorrido`),
  obtenerPorEmpresa: (empresaId) => api.get(`/empresas/${empresaId}/viajes`, TODO),
  obtenerPorChofer: (usuarioId) => api.get(`/usuarios/${usuarioId}/viajes`),
  obtenerAsientosOcupados: (id) => api.get(`/viajes/${id}/asientos`),
  crear: (data) => api.post('/viajes', data),
  actualizar: (id, data) => api.put(`/viajes/${id}`, data),
  eliminar: (id) => api.delete(`/viajes/${id}`),
};

export const transporteService = {
  listarTodas: () => api.get('/transportes', TODO),
  obtenerPorEmpresa: (empresaId) => api.get(`/empresas/${empresaId}/transportes`, TODO),
  crear: (data) => api.post('/transportes', data),
};

export const empresaService = {
  crear: (data) => api.post('/empresas', data),
  obtenerUsuarios: (empresaId) => api.get(`/empresas/${empresaId}/usuarios`),
  listarTodas: () => api.get('/empresas', TODO),
  obtenerPorId: (id) => api.get(`/empresas/${id}`),
  actualizar: (id, data) => api.patch(`/empresas/${id}`, data),
  asignarDueno: (empresaId, usuarioId) => api.put(`/empresas/${empresaId}/dueno`, { usuarioId }),
};

export const usuarioService = {
  listarTodos: () => api.get('/usuarios', TODO),
  obtenerChoferesPorEmpresa: (empresaId) => api.get(`/empresas/${empresaId}/choferes`),
  registrarEmpleado: (empresaId, data) => api.post(`/empresas/${empresaId}/empleados`, data),
  actualizar: (id, data) => api.patch(`/usuarios/${id}`, data),
};

export const reservaService = {
  // Admin: todas · empresa/mostrador: las de su empresa · cliente: las propias.
  listarTodas: () => api.get('/reservas', TODO),
  crear: (reservaData) => api.post('/reservas', reservaData),
  obtenerPorUsuario: () => api.get('/reservas', TODO),
  obtenerPorEmpresa: (empresaId) => api.get(`/empresas/${empresaId}/reservas`, TODO),
  obtenerPasajerosPorViaje: (viajeId) => api.get(`/viajes/${viajeId}/pasajeros`),
  cancelar: (id) => api.delete(`/reservas/${id}`),
};

export const pagoService = {
  // Crea la preferencia de Mercado Pago (409 PAGO_YA_APROBADO si ya está paga). Sirve también para reintentar.
  crearPreferencia: (reservaId) => api.post(`/reservas/${reservaId}/pagos`),
  obtenerEstado: (reservaId) => api.get(`/reservas/${reservaId}/estado-pago`),
  obtenerPagos: (reservaId) => api.get(`/reservas/${reservaId}/pagos`),
  obtenerMetricasComisiones: () => api.get('/pagos/metricas'),
  // Pagos online y cobros de mostrador: { desde, hasta, estado, tipo, empresaId, page, limit }
  listarCobros: (params) => api.get('/pagos', { params }),
  actualizarComisionEmpresa: (empresaId, comisionPorcentaje) => api.put(`/empresas/${empresaId}/comision`, { comisionPorcentaje }),
  obtenerUrlOAuth: (empresaId) => api.get(`/empresas/${empresaId}/mercado-pago/oauth-url`),
  vincularMercadoPago: (empresaId, data) => api.put(`/empresas/${empresaId}/mercado-pago`, data),
  desvincularMercadoPago: (empresaId) => api.delete(`/empresas/${empresaId}/mercado-pago`),
};

// Direcciones y mapas (OpenStreetMap, a través del backend).
export const geoService = {
  buscar: (q, cerca, config = {}) => api.get('/geo/buscar', { params: { q, cerca: cerca || undefined }, ...config }),
  direccionDePunto: (lat, lng) => api.get('/geo/reverse', { params: { lat, lng } }),
  centroDeLocalidad: (nombre) => api.get('/geo/localidad', { params: { nombre } }),
};

// Notificaciones (campanita) y suscripción del navegador a Web Push.
export const notificacionService = {
  listar: () => api.get('/notificaciones', { params: { limit: 50 } }),
  contarNoLeidas: () => api.get('/notificaciones/no-leidas'),
  marcarLeida: (id) => api.patch(`/notificaciones/${id}`, { leida: true }),
  marcarTodas: () => api.patch('/notificaciones', { leida: true }),
  claveWeb: () => api.get('/notificaciones/clave-web'),
  registrarNavegador: (suscripcion) => api.post('/notificaciones/dispositivos', { plataforma: 'web', suscripcion }),
  quitarNavegador: (endpoint) => api.delete('/notificaciones/dispositivos', { data: { token: endpoint } }),
};

export default api;
