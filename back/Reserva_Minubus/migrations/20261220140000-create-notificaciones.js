'use strict';

/**
 * Notificaciones push.
 *
 * - DispositivosPush: teléfonos (token de Expo) donde cada usuario recibe avisos.
 *   Un token pertenece a un solo usuario: si en el teléfono entra otra cuenta, pasa a ella.
 * - Notificaciones: historial que se ve en la app (campanita). El índice único
 *   (usuario_id, reserva_id, tipo) evita mandar dos veces el mismo aviso de una reserva.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('DispositivosPush', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      usuario_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'Usuarios', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      token: { type: Sequelize.STRING(255), allowNull: false },
      plataforma: { type: Sequelize.STRING(20), allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('DispositivosPush', ['token'], { unique: true, name: 'dispositivos_push_token_unique' });
    await queryInterface.addIndex('DispositivosPush', ['usuario_id'], { name: 'dispositivos_push_usuario_id_idx' });

    await queryInterface.createTable('Notificaciones', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      usuario_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'Usuarios', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      reserva_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'Reservas', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      tipo: { type: Sequelize.STRING(40), allowNull: false },
      titulo: { type: Sequelize.STRING(120), allowNull: false },
      mensaje: { type: Sequelize.STRING(500), allowNull: false },
      datos: { type: Sequelize.JSONB, allowNull: true },
      leida: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      createdAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updatedAt: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('Notificaciones', ['usuario_id', 'createdAt'], { name: 'notificaciones_usuario_fecha_idx' });
    await queryInterface.addIndex('Notificaciones', ['usuario_id', 'reserva_id', 'tipo'], {
      unique: true,
      name: 'notificaciones_usuario_reserva_tipo_unique',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Notificaciones');
    await queryInterface.dropTable('DispositivosPush');
  },
};
