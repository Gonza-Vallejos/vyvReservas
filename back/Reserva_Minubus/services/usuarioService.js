const { findMaybePaginated, mapResult } = require("../utils/pagination");
const { Usuario, UsuarioEmpresa, Empresa } = require("../models");
const bcrypt = require("bcrypt");
const authService = require("./authService");
const { PROFILES } = require("../utils/constants");
const { TERMINOS_VERSION } = require("../utils/legal");
const { NotFoundError, AuthorizationError } = require("../utils/AppError");

class UsuarioService {
  /**
   * Listado para el admin: cada usuario con su empresa (si tiene).
   * Con `empresaId` devuelve solo los usuarios asociados a esa empresa.
   */
  async getAll(pagination = null, { empresaId = null } = {}) {
    const usuarios = await findMaybePaginated(Usuario, {
      where: { eliminado: "no" },
      order: [["id", "ASC"]],
      attributes: { exclude: ["eliminado"] },
      include: [
        {
          model: UsuarioEmpresa,
          attributes: ["id", "id_empresa"],
          where: empresaId ? { id_empresa: empresaId } : undefined,
          required: Boolean(empresaId),
          include: [{ model: Empresa, attributes: ["id", "nombre"], required: false }]
        }
      ]
    }, pagination);
    return mapResult(usuarios, (u) => {
      const { UsuarioEmpresas, ...json } = u.toJSON();
      const empresa = UsuarioEmpresas?.[0]?.Empresa || null;
      const idEmpresa = UsuarioEmpresas?.[0]?.id_empresa || null;
      return {
        ...json,
        empresa: empresa ? { id: empresa.id, nombre: empresa.nombre } : null,
        id_empresa: idEmpresa,
        idEmpresa
      };
    });
  }

  async getById(id) {
    const usuario = await Usuario.findOne({
      where: { id, eliminado: "no" },
      attributes: { exclude: ["eliminado"] }
    });
    return usuario;
  }

  async create(userData) {
    const { contrasenia, email } = userData;
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(contrasenia, saltRounds);
    const { token: tokenVerificacion, hash: tokenHash } = authService.newVerificationToken();

    // Solo se aceptan campos explícitos: nunca perfil, verificado, eliminado, tokens, etc.
    const nuevoUsuario = await Usuario.create({
      nombre: String(userData.nombre).trim(),
      apellido: String(userData.apellido).trim(),
      dni: Number(userData.dni),
      telefono: String(userData.telefono),
      email: String(email).trim().toLowerCase(),
      usuario: String(userData.usuario).trim(),
      contrasenia: hashedPassword,
      perfil_id: PROFILES.CLIENTE,
      verificado: false,
      tokenVerificacion: tokenHash,
      // Consentimiento: el validador exige aceptaTerminos === true.
      terminosVersion: TERMINOS_VERSION,
      terminosAceptadosEn: new Date(),
    });

    await authService.sendVerificationEmail(nuevoUsuario.email, tokenVerificacion);
    return nuevoUsuario;
  }

  async createEmployee(userData, empresaId) {
    const perfilId = Number(userData.perfil_id);
    if (![PROFILES.CHOFER, PROFILES.MOSTRADOR].includes(perfilId)) {
      throw new Error("INVALID_EMPLOYEE_PROFILE");
    }

    if (!empresaId) {
      throw new Error("EMPRESA_REQUIRED");
    }

    if (!userData.contrasenia) {
      throw new Error("PASSWORD_REQUIRED");
    }
    const hashedPassword = await bcrypt.hash(userData.contrasenia, 10);
    
    // Si no enviaron 'usuario', autogenerar basado en nombre.apellido o DNI
    const baseUsername = userData.usuario 
      ? userData.usuario.trim().toLowerCase() 
      : `${(userData.nombre || 'user').trim().toLowerCase().replace(/\s+/g, '')}.${(userData.dni || Math.floor(Math.random()*10000))}`.slice(0, 24);

    const telefono = userData.telefono || `3794${Math.floor(100000 + Math.random() * 900000)}`;

    // Crear usuario ya verificado (lo crea la empresa)
    const nuevoUsuario = await Usuario.create({
      nombre: userData.nombre?.trim(),
      apellido: userData.apellido?.trim(),
      dni: parseInt(userData.dni, 10),
      email: userData.email?.trim().toLowerCase(),
      telefono,
      usuario: baseUsername,
      contrasenia: hashedPassword,
      perfil_id: perfilId,
      verificado: true,
      eliminado: "no"
    });

    // Vincular con la empresa si se especificó
    if (empresaId) {
      await UsuarioEmpresa.create({
        id_usuario: nuevoUsuario.id,
        id_empresa: parseInt(empresaId, 10)
      });
    }

    return nuevoUsuario;
  }

  async update(id, updateData) {
    const allowedFields = ["nombre", "apellido", "dni", "telefono", "email", "usuario"];
    const changes = Object.fromEntries(
      Object.entries(updateData).filter(([key, value]) => allowedFields.includes(key) && value !== undefined)
    );

    if (changes.dni !== undefined) changes.dni = Number(changes.dni);
    if (changes.nombre !== undefined) changes.nombre = String(changes.nombre).trim();
    if (changes.apellido !== undefined) changes.apellido = String(changes.apellido).trim();
    if (changes.telefono !== undefined) changes.telefono = String(changes.telefono).replace(/\D/g, "");

    const [rowsUpdated] = await Usuario.update(changes, {
      where: { id, eliminado: "no" },
    });
    return rowsUpdated > 0;
  }

  /**
   * Cambia el perfil de un usuario.
   *  - Nadie puede crear ni modificar administradores por la API.
   *  - El admin puede asignar cliente, mostrador, chofer o empresa.
   *  - El dueño de una empresa solo alterna chofer ⇄ mostrador de su personal
   *    (que pertenezca a su empresa lo verifica requireUsuarioAccess en la ruta).
   */
  async updatePerfil(id, perfilId, solicitante) {
    const usuario = await Usuario.findOne({ where: { id, eliminado: "no" }, attributes: ["id", "perfil_id"] });
    if (!usuario) throw new NotFoundError("Usuario");
    if (usuario.perfil_id === PROFILES.ADMIN || perfilId === PROFILES.ADMIN) {
      throw new AuthorizationError("No se puede asignar ni modificar el perfil de administrador.");
    }
    if (solicitante.perfil_id !== PROFILES.ADMIN) {
      const personal = [PROFILES.MOSTRADOR, PROFILES.CHOFER];
      if (!personal.includes(usuario.perfil_id) || !personal.includes(perfilId)) {
        throw new AuthorizationError("Solo podés cambiar entre chofer y mostrador a tu personal.");
      }
    }
    await Usuario.update({ perfil_id: perfilId }, { where: { id } });
    return this.getById(id);
  }

  async delete(id) {
    const [rowsUpdated] = await Usuario.update(
      { eliminado: "si" },
      { where: { id } }
    );
    return rowsUpdated > 0;
  }

  async updatePassword(id, contraseniaActual, nuevaContrasenia) {
    const usuario = await Usuario.scope("withSecrets").findByPk(id);
    if (!usuario) return { error: "NOT_FOUND" };

    const coincide = await bcrypt.compare(contraseniaActual, usuario.contrasenia);
    if (!coincide) return { error: "INVALID_PASSWORD" };

    const nuevaHash = await bcrypt.hash(nuevaContrasenia, 10);
    usuario.contrasenia = nuevaHash;
    await usuario.save();
    return { success: true };
  }


  async getChoferesByEmpresa(empresaId) {
    const list = await Usuario.findAll({
      where: {
        perfil_id: PROFILES.CHOFER,
        eliminado: "no",
      },
      attributes: { exclude: ["contrasenia", "tokenVerificacion", "recuperacionToken"] },
      include: [
        {
          model: UsuarioEmpresa,
          required: true,
          where: { id_empresa: empresaId },
          include: [{ model: Empresa }],
        },
      ],
    });

    return list.map((u) => {
      const plain = u.get({ plain: true });
      const ue = plain.UsuarioEmpresas?.[0];
      return {
        ...plain,
        usuarioEmpresa_id: ue ? ue.id : null,
        usuarioEmpresaId: ue ? ue.id : null,
        empresa_id: ue ? ue.id_empresa : null,
        empresaId: ue ? ue.id_empresa : null,
        empresaNombre: ue?.Empresa?.nombre || null,
      };
    });
  }
}

module.exports = new UsuarioService();
