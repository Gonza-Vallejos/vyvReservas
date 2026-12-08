'use strict';

/**
 * Montos de dinero y porcentajes: FLOAT -> NUMERIC.
 * `previous` es el tipo que tenía cada columna antes (Viajes.precio y DetalleVenta
 * ya eran NUMERIC(10,2) en la base de producción); `down` vuelve a ese tipo.
 * FLOAT acumula errores de redondeo (0.1 + 0.2 != 0.3); NUMERIC es exacto.
 * Los valores existentes se redondean a 2 decimales al convertir.
 */
const COLUMNS = [
  { table: 'Viajes', column: 'precio', type: 'NUMERIC(12,2)', previous: 'NUMERIC(10,2)' },
  { table: 'Pagos', column: 'monto', type: 'NUMERIC(12,2)', previous: 'DOUBLE PRECISION' },
  { table: 'Pagos', column: 'monto_comision', type: 'NUMERIC(12,2)', previous: 'DOUBLE PRECISION' },
  { table: 'Pagos', column: 'monto_empresa', type: 'NUMERIC(12,2)', previous: 'DOUBLE PRECISION' },
  { table: 'Pagos', column: 'porcentaje_comision', type: 'NUMERIC(5,2)', previous: 'DOUBLE PRECISION' },
  { table: 'DetalleVenta', column: 'subTotal', type: 'NUMERIC(12,2)', previous: 'NUMERIC(10,2)' },
  { table: 'DetalleVenta', column: 'descuento', type: 'NUMERIC(12,2)', previous: 'NUMERIC(10,2)' },
  { table: 'DetalleVenta', column: 'precioFinal', type: 'NUMERIC(12,2)', previous: 'NUMERIC(10,2)' },
  { table: 'Empresa', column: 'comision_porcentaje', type: 'NUMERIC(5,2)', previous: 'DOUBLE PRECISION' },
];

const alter = (queryInterface, transaction, { table, column, type }) =>
  queryInterface.sequelize.query(
    `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE ${type} USING ROUND("${column}"::numeric, 2)`,
    { transaction }
  );

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const col of COLUMNS) await alter(queryInterface, transaction, col);
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const { table, column, previous } of COLUMNS) {
        await queryInterface.sequelize.query(
          `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE ${previous} USING "${column}"::${previous}`,
          { transaction }
        );
      }
    });
  },
};
