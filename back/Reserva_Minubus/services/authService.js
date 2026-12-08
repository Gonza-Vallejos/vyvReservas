const { Usuario, Perfil, UsuarioEmpresa, Sequelize } = require("../models");
const { Op } = require("sequelize");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const emailService = require("./emailService");

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hora
const BCRYPT_ROUNDS = 10;

// Hash bcrypt fijo para comparar cuando el usuario no existe: el login tarda lo
// mismo exista o no la cuenta (evita enumerar usuarios por tiempo de respuesta).
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", BCRYPT_ROUNDS);

/** Los tokens de un solo uso se guardan hasheados: una fuga de la DB no permite usarlos. */
const hashToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

const requireEmailVerification = () => process.env.REQUIRE_EMAIL_VERIFICATION !== "false";
const emailWhere = (email) =>
  Sequelize.where(Sequelize.fn("LOWER", Sequelize.col("email")), String(email).trim().toLowerCase());

const apiBaseUrl = () => (process.env.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");

class AuthService {
  hashToken(token) {
    return hashToken(token);
  }

  async login(usuario, contrasenia) {
    const cleanUser = typeof usuario === "string" ? usuario.trim().toLowerCase() : "";
    // No modificar contraseñas: los espacios pueden ser parte de una contraseña válida.
    const cleanPass = typeof contrasenia === "string" ? contrasenia : "";

    const user = await Usuario.scope("withSecrets").findOne({
      where: {
        eliminado: "no",
        [Op.or]: [
          Sequelize.where(Sequelize.fn("LOWER", Sequelize.col("usuario")), cleanUser),
          Sequelize.where(Sequelize.fn("LOWER", Sequelize.col("email")), cleanUser),
        ],
      },
      include: [Perfil, UsuarioEmpresa],
    });

    const valid = await bcrypt.compare(cleanPass, user?.contrasenia || DUMMY_HASH);
    if (!user) throw new Error("USER_NOT_FOUND");
    if (!valid) throw new Error("INVALID_PASSWORD");
    if (requireEmailVerification() && !user.verificado) throw new Error("EMAIL_NOT_VERIFIED");

    const empresaId = user.UsuarioEmpresas?.[0]?.id_empresa || null;
    const tipoPerfil = user.Perfil ? user.Perfil.tipo : "usuarioCliente";

    const token = jwt.sign(
      {
        id: user.id,
        nombre: user.nombre,
        usuario: user.usuario,
        perfil: tipoPerfil,
        perfil_id: user.perfil_id,
        empresa_id: empresaId,
      },
      process.env.JWT_SECRET,
      { expiresIn: "2h" }
    );

    return {
      token,
      usuario: {
        id: user.id,
        nombre: user.nombre,
        apellido: user.apellido,
        dni: user.dni,
        telefono: user.telefono,
        email: user.email,
        usuario: user.usuario,
        perfil_id: user.perfil_id,
        perfil: tipoPerfil,
        id_empresa: empresaId,
      },
    };
  }

  /** Genera un token nuevo de verificación: devuelve el token en claro y guarda su hash. */
  newVerificationToken() {
    const token = crypto.randomUUID();
    return { token, hash: hashToken(token) };
  }

  async verifyToken(token) {
    // Compatibilidad: cuentas creadas antes de hashear el token lo tienen en claro.
    const usuario = await Usuario.findOne({
      where: {
        verificado: false,
        tokenVerificacion: { [Op.in]: [hashToken(token), token] },
      },
    });
    if (!usuario) throw new Error("INVALID_TOKEN");

    usuario.verificado = true;
    usuario.tokenVerificacion = null;
    usuario.fechaVerificacion = new Date();
    await usuario.save();
    return usuario;
  }

  async sendVerificationEmail(email, token) {
    await emailService.sendAccountEmail({
      to: email,
      subject: "Verificá tu cuenta",
      title: "¡Gracias por registrarte!",
      intro: "Hacé clic en el botón para verificar tu cuenta.",
      buttonText: "Verificar cuenta",
      link: `${apiBaseUrl()}/api/v1/auth/verificar/${token}`,
    });
  }

  /** Reenvía el email de verificación. Silencioso si el email no existe o ya está verificado. */
  async resendVerification(email) {
    const usuario = await Usuario.findOne({
      where: { [Op.and]: [emailWhere(email), { eliminado: "no", verificado: false }] },
    });
    if (!usuario) return;
    const { token, hash } = this.newVerificationToken();
    usuario.tokenVerificacion = hash;
    await usuario.save();
    await this.sendVerificationEmail(usuario.email, token);
  }

  async requestPasswordReset(email) {
    const usuario = await Usuario.findOne({
      where: { [Op.and]: [emailWhere(email), { eliminado: "no" }] },
    });
    if (!usuario) return; // Respuesta idéntica exista o no la cuenta

    const token = crypto.randomBytes(32).toString("hex");
    usuario.recuperacionToken = hashToken(token);
    usuario.recuperacionTokenExpira = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await usuario.save();

    await emailService.sendAccountEmail({
      to: usuario.email,
      subject: "Restablecer contraseña",
      title: "Restablecer contraseña",
      intro: "Recibimos un pedido para cambiar tu contraseña. El enlace vence en 1 hora.",
      buttonText: "Restablecer contraseña",
      link: `${apiBaseUrl()}/api/v1/auth/abrir-app/${token}`,
    });
  }

  async resetPassword(token, nuevaContrasenia) {
    const usuario = await Usuario.findOne({
      where: {
        recuperacionToken: hashToken(token),
        recuperacionTokenExpira: { [Op.gt]: new Date() },
        eliminado: "no",
      },
    });
    if (!usuario) throw new Error("INVALID_OR_EXPIRED_TOKEN");

    usuario.contrasenia = await bcrypt.hash(nuevaContrasenia, BCRYPT_ROUNDS);
    usuario.recuperacionToken = null;
    usuario.recuperacionTokenExpira = null;
    // Si pudo leer el email de recuperación, el email está verificado.
    usuario.verificado = true;
    await usuario.save();
  }
}

module.exports = new AuthService();
