"use strict";
const { Model } = require("sequelize");

/** Aviso para un usuario: se guarda (campanita de la app) y se envía como push. */
module.exports = (sequelize, DataTypes) => {
  class Notificacion extends Model {}

  Notificacion.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      usuario_id: { type: DataTypes.INTEGER, allowNull: false },
      reserva_id: { type: DataTypes.INTEGER, allowNull: true },
      tipo: { type: DataTypes.STRING(40), allowNull: false },
      titulo: { type: DataTypes.STRING(120), allowNull: false },
      mensaje: { type: DataTypes.STRING(500), allowNull: false },
      datos: { type: DataTypes.JSONB, allowNull: true },
      leida: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    },
    {
      sequelize,
      modelName: "Notificacion",
      tableName: "Notificaciones",
      timestamps: true,
    }
  );

  return Notificacion;
};
