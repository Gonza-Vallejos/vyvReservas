'use strict';

/**
 * Registro de la aceptación de los términos y la política de privacidad:
 * qué versión aceptó cada usuario y cuándo (Ley 25.326: consentimiento informado).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('Usuarios', 'terminosVersion', { type: Sequelize.STRING(20), allowNull: true });
    await queryInterface.addColumn('Usuarios', 'terminosAceptadosEn', { type: Sequelize.DATE, allowNull: true });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('Usuarios', 'terminosAceptadosEn');
    await queryInterface.removeColumn('Usuarios', 'terminosVersion');
  },
};
