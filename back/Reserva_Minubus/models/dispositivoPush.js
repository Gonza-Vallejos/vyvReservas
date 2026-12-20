"use strict";
const { Model } = require("sequelize");

/** Teléfono donde un usuario recibe notificaciones push (token de Expo). */
module.exports = (sequelize, DataTypes) => {
  class DispositivoPush extends Model {}

  DispositivoPush.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      usuario_id: { type: DataTypes.INTEGER, allowNull: false },
      token: { type: DataTypes.STRING(255), allowNull: false, unique: true },
      plataforma: { type: DataTypes.STRING(20), allowNull: false },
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
