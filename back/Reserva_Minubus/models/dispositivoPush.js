"use strict";
const { Model } = require("sequelize");

/** Teléfono (Expo) o navegador (Web Push) donde un usuario recibe notificaciones. */
module.exports = (sequelize, DataTypes) => {
  class DispositivoPush extends Model {}

  DispositivoPush.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      usuario_id: { type: DataTypes.INTEGER, allowNull: false },
      // Expo: ExponentPushToken[...]. Web: URL del servicio de push del navegador.
      token: { type: DataTypes.TEXT, allowNull: false, unique: true },
      plataforma: { type: DataTypes.STRING(20), allowNull: false }, // android | ios | web
      // Solo web: { endpoint, keys: { p256dh, auth } } para cifrar el mensaje.
      suscripcion: { type: DataTypes.JSONB, allowNull: true },
    },
    {
      sequelize,
      modelName: "DispositivoPush",
      tableName: "DispositivosPush",
      timestamps: true,
    }
  );

  return DispositivoPush;
};
