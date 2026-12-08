"use strict";
const { Model } = require("sequelize");
const { decimalField } = require("./types/decimal");

module.exports = (sequelize, DataTypes) => {
  class DetalleVenta extends Model {
    static associate(models) {
      // Definir asociaciones aquí
      DetalleVenta.belongsTo(models.Ventas, {
        foreignKey: "ventas_id",
        targetKey: "id",
      });
    }
  }

  DetalleVenta.init(
    {
      formaPago: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      subTotal: decimalField(DataTypes, "subTotal", { allowNull: false }),
      descuento: decimalField(DataTypes, "descuento"),
      precioFinal: decimalField(DataTypes, "precioFinal", { allowNull: false }),
      ventas_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      eliminado: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "no",
      },
    },
    {
      sequelize,
      modelName: "DetalleVenta",
      tableName: "DetalleVenta",
    }
  );

  return DetalleVenta;
};
