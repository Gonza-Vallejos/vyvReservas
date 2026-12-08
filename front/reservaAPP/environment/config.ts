/**
 * URL del backend. Se configura con la variable de Expo EXPO_PUBLIC_API_URL
 * (en .env para desarrollo, o en eas.json / el panel de EAS para cada build):
 *
 *   EXPO_PUBLIC_API_URL=http://192.168.1.106:3000   # backend local en tu red
 *
 * Si no está definida se usa el backend de producción.
 */
const PRODUCCION = "https://vyvreservas-api.onrender.com";

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || PRODUCCION).trim().replace(/\/+$/, "");

/** Base de la API v1. */
export const API_V1_URL = `${API_URL}/api/v1`;
