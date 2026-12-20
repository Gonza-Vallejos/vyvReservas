'use strict';

/**
 * Push en la web (Web Push / PWA).
 *
 * - token pasa a TEXT: para la web es la URL del servicio de push del navegador
 *   (Mozilla, por ejemplo, usa direcciones de más de 255 caracteres).
 * - suscripcion: claves de cifrado del navegador ({ endpoint, keys: { p256dh, auth } }).
 *   Vacía para los teléfonos (Expo).
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('DispositivosPush', 'token', { type: Sequelize.TEXT, allowNull: false });
    await queryInterface.addColumn('DispositivosPush', 'suscripcion', { type: Sequelize.JSONB, allowNull: true });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.sequelize.query(`DELETE FROM "DispositivosPush" WHERE plataforma = 'web'`);
    await queryInterface.removeColumn('DispositivosPush', 'suscripcion');
    await queryInterface.changeColumn('DispositivosPush', 'token', { type: Sequelize.STRING(255), allowNull: false });
  },
};
