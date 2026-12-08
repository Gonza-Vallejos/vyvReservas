import axios, { AxiosResponse } from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_V1_URL } from "../environment/config";

/**
 * Cliente HTTP de la app para la API v1 (`/api/v1`).
 * Agrega el token de sesión (Bearer) en cada request.
 */
export const apiClient = axios.create({
  baseURL: API_V1_URL,
  timeout: 15000,
});

apiClient.interceptors.request.use(
  async (config) => {
    const token = await AsyncStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (__DEV__) {
      console.error("API Error:", error.response?.config?.url, error.response?.data);
    }
    return Promise.reject(error);
  }
);

/** La API responde { success, message, data, meta? }: devuelve `data`. */
export const datos = <T = any>(response: AxiosResponse): T => response.data?.data as T;

/** Los listados se paginan (20 por defecto, máximo 100): pide la página más grande. */
export const TODO = { params: { limit: 100 } };

/** Mensaje de error para mostrar (primer error de validación o `message`). */
export const mensajeDeError = (error: any, porDefecto = "Ocurrió un error") =>
  error?.response?.data?.errors?.[0]?.msg || error?.response?.data?.message || porDefecto;

export default apiClient;
