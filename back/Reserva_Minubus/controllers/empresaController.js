const empresaService = require("../services/empresaService");
const { sendSuccess, sendError, sendList } = require("../utils/responseHandler");
const { parsePagination } = require("../utils/pagination");
const { Usuario, UsuarioEmpresa } = require("../models");

// Obtener todas las empresas
exports.obtenerEmpresas = async (req, res) => {
  try {
    const pagination = parsePagination(req);
    const empresas = await empresaService.getAll(pagination);
    sendList(res, empresas, pagination);
  } catch (error) {
    sendError(res, "Error al obtener las empresas", 500, error);
  }
};

// Obtener una Empresa por ID
exports.obtenerEmpresaId = async (req, res) => {
  try {
    const empresa = await empresaService.getById(req.params.id);
    if (!empresa) {
      return sendError(res, "Empresa no encontrada", 404);
    }
    sendSuccess(res, empresa);
  } catch (error) {
    sendError(res, "Error al obtener la Empresa", 500, error);
  }
};

// Crear una nueva empresa
exports.crearEmpresa = async (req, res) => {
  try {
    const nuevaEmpresa = await empresaService.create(req.body);
    sendSuccess(res, nuevaEmpresa, "Empresa creada correctamente", 201);
  } catch (error) {
    sendError(res, "Error al crear la empresa", 500, error);
  }
};

// Actualizar una empresa existente
exports.actualizarEmpresa = async (req, res) => {
  try {
    const actualizado = await empresaService.update(req.params.id, req.body);
    if (!actualizado) {
      return sendError(res, "Empresa no encontrada o sin cambios", 404);
    }
    sendSuccess(res, null, "Empresa actualizada");
  } catch (error) {
    sendError(res, "Error al actualizar la empresa", 500, error);
  }
};

// Eliminar una empresa
exports.eliminarEmpresa = async (req, res) => {
  try {
    const eliminado = await empresaService.delete(req.params.id);
    if (!eliminado) {
      return sendError(res, "Empresa no encontrada", 404);
    }
    sendSuccess(res, null, "Empresa eliminada");
  } catch (error) {
    sendError(res, "Error al eliminar la empresa", 500, error);
  }
};

// Asignar dueño a empresa
exports.asignarDueno = async (req, res) => {
  try {
    const { usuarioId } = req.body;
    const empresaId = req.params.id;

    // Validación
    if (!usuarioId) {
      return sendError(res, "Se requiere usuarioId", 400);
    }

    const parsedEmpresaId = parseInt(empresaId, 10);
    const parsedUsuarioId = parseInt(usuarioId, 10);

    if (isNaN(parsedEmpresaId) || isNaN(parsedUsuarioId)) {
      return sendError(res, "IDs inválidos", 400);
    }

    // Verificar que la empresa existe
    const empresa = await empresaService.getById(parsedEmpresaId);
    if (!empresa) {
      return sendError(res, "Empresa no encontrada", 404);
    }

    // Verificar que el usuario existe
    const usuario = await Usuario.findByPk(parsedUsuarioId);
    if (!usuario) {
      return sendError(res, "Usuario no encontrado", 404);
    }

    // No permitir asignar como dueño a un administrador
    if (Number(usuario.perfil_id) === 1) {
      return sendError(res, "No se puede asignar un administrador como dueño de empresa", 400);
    }

    // Quitar rol de dueño anterior para esta empresa (si existe)
    const relacionesPrevias = await UsuarioEmpresa.findAll({
      where: { id_empresa: parsedEmpresaId }
    });
    const usuariosPreviosIds = relacionesPrevias.map((r) => r.id_usuario);
    if (usuariosPreviosIds.length > 0) {
      await Usuario.update(
        { perfil_id: 2 }, // Vuelve a cliente
        { where: { id: usuariosPreviosIds, perfil_id: 5 } }
      );
    }

    // Asignar perfil 5 (usuarioEmpresa / Dueño) al nuevo usuario
    await Usuario.update(
      { perfil_id: 5 },
      { where: { id: parsedUsuarioId } }
    );

    // Crear o asegurar relación en la tabla usuarioEmpresa
    await UsuarioEmpresa.findOrCreate({
      where: { id_usuario: parsedUsuarioId, id_empresa: parsedEmpresaId },
      defaults: { id_usuario: parsedUsuarioId, id_empresa: parsedEmpresaId }
    });

    sendSuccess(res, null, "Dueño asignado correctamente");
  } catch (error) {
    console.error("Error al asignar dueño:", error);
    sendError(res, "Error al asignar dueño", 500, error);
  }
};
