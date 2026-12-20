'use strict';

/**
 * Quién registró cada cobro en mostrador (mostrador o chofer), para controlar
 * la caja de cada persona. Los cobros anteriores quedan en NULL (sin dato).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Ventas', 'usuario_id', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: { model: 'Usuarios', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
    await queryInterface.addIndex('Ventas', ['usuario_id'], { name: 'ventas_usuario_id_idx' });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('Ventas', 'ventas_usuario_id_idx');
    await queryInterface.removeColumn('Ventas', 'usuario_id');
  },
};
