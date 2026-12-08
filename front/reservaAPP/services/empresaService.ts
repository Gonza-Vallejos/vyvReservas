import { apiClient, datos, TODO } from "./apiClient";

export const obtenerEmpresaPorId = async (id: number) => datos(await apiClient.get(`/empresas/${id}`));

export const crearEmpresa = async (empresaData: any) => (await apiClient.post("/empresas", empresaData)).data;

export const actualizarEmpresa = async (id: number, empresaData: any) =>
  (await apiClient.patch(`/empresas/${id}`, empresaData)).data;

export const obtenerEmpresas = async () => datos<any[]>(await apiClient.get("/empresas", TODO)) || [];

export const asociarUsuarioEmpresa = async (usuarioId: number, empresaId: number) =>
  (await apiClient.put(`/empresas/${empresaId}/usuarios/${usuarioId}`)).data;

/** Id de la empresa a la que pertenece el usuario (o null). */
export const obtenerUsuarioEmpresaAsociado = async (usuarioId: number): Promise<number | null> =>
  datos<{ empresa_id: number | null }>(await apiClient.get(`/usuarios/${usuarioId}/empresa`))?.empresa_id ?? null;

export const desasociarUsuarioEmpresa = async (usuarioId: number) => {
  const empresaId = await obtenerUsuarioEmpresaAsociado(usuarioId);
  if (!empresaId) return null;
  return (await apiClient.delete(`/empresas/${empresaId}/usuarios/${usuarioId}`)).data;
};

export const eliminarEmpresa = async (id: number) => (await apiClient.delete(`/empresas/${id}`)).data;
