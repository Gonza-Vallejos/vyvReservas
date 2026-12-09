"use strict";
const { Model } = require("sequelize");
const { decimalField } = require("./types/decimal");
module.exports = (sequelize, DataTypes) => {
  class Pasajeros extends Model {
    static associate(models) {
      // Asociación con el modelo Reserva
      Pasajeros.belongsTo(models.Reserva, {
        foreignKey: "reserva_id",
        targetKey: "id",
      });
    }
  }

  Pasajeros.init(
    {
      nombre: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      apellido: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      dni: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      ubicacionOrigen: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      ubicacionDestino: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      // Coordenadas de subida y bajada (opcionales; ver migración 20261209120000).
      origenLat: decimalField(DataTypes, "origenLat", { precision: 9, scale: 6, allowNull: true }),
      origenLng: decimalField(DataTypes, "origenLng", { precision: 9, scale: 6, allowNull: true }),
      destinoLat: decimalField(DataTypes, "destinoLat", { precision: 9, scale: 6, allowNull: true }),
      destinoLng: decimalField(DataTypes, "destinoLng", { precision: 9, scale: 6, allowNull: true }),
      reserva_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      numeroAsiento: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      eliminado: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "no",
      },
    },
    {
      sequelize,
      modelName: "Pasajeros",
      tableName: "pasajeros",
      timestamps: false,
    }
  );

  return Pasajeros;
};
