import { apiClient, datos, TODO } from "./apiClient";

export const obtenerUsuarioPorId = async (id: number) => datos(await apiClient.get(`/usuarios/${id}`));

/** Solo datos personales: nombre, apellido, dni, telefono, email, usuario. */
export const actualizarUsuario = async (id: number, usuarioData: any) =>
  (await apiClient.patch(`/usuarios/${id}`, usuarioData)).data;

/** Todos los usuarios (solo admin). */
export const obtenerUsuarios = async (): Promise<any[]> => datos(await apiClient.get("/usuarios", TODO)) || [];

/** Cambia el perfil: admin → cualquiera salvo admin; dueño de empresa → chofer/mostrador de su personal. */
export const actualizarPerfil = async (id: number, perfil_id: number) =>
  (await apiClient.put(`/usuarios/${id}/perfil`, { perfilId: perfil_id })).data;

export const actualizarContraseña = async (id: number, data: { contraseniaActual: string; nuevaContrasenia: string }) =>
  (await apiClient.put(`/usuarios/${id}/contrasenia`, data)).data;

export const obtenerUsuariosPorEmpresa = async (empresaId: number): Promise<any[]> =>
  datos(await apiClient.get(`/empresas/${empresaId}/usuarios`)) || [];

export const eliminarUsuario = async (id: number) => (await apiClient.delete(`/usuarios/${id}`)).data;

export const obtenerUsuariosChoferPorEmpresa = async (empresaId: number): Promise<any[]> =>
  datos(await apiClient.get(`/empresas/${empresaId}/choferes`)) || [];
