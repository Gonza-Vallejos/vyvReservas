import { apiClient } from "./apiClient";

/** Devuelve { success, message, data: { token, usuario } }. 403 + code EMAIL_NOT_VERIFIED si no verificó el email. */
export const loginUsuario = async (usuario: string, contrasenia: string) => {
  const response = await apiClient.post("/auth/login", { usuario, contrasenia });
  return response.data;
};

export const registrarUsuario = async (usuarioData: any) => {
  try {
    const response = await apiClient.post("/usuarios", usuarioData);
    return response.data;
  } catch (error: any) {
    throw error.response?.data || { message: "Error desconocido al registrar" };
  }
};

/** Siempre responde 200 (no revela si el email existe). */
export const enviarEmailRecuperacion = async (email: string, _plataforma?: string) => {
  const response = await apiClient.post("/auth/recuperar-contrasenia", { email });
  return response.data;
};

export const resetearContrasenia = async (token: string, nuevaContrasenia: string) => {
  const response = await apiClient.post(`/auth/resetear-contrasenia/${token}`, { nuevaContrasenia });
  return response.data;
};

/** Reenvía el email de verificación. Siempre responde 200. */
export const reenviarVerificacion = async (email: string) => {
  const response = await apiClient.post("/auth/reenviar-verificacion", { email });
  return response.data;
};

/** Elimina la cuenta del usuario logueado (solo clientes). Pide la contraseña para confirmar. */
export const eliminarCuenta = async (contrasenia: string) => {
  const response = await apiClient.delete("/auth/cuenta", { data: { contrasenia } });
  return response.data;
};
