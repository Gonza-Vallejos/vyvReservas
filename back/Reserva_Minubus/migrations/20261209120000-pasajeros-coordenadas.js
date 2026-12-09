'use strict';

/**
 * Coordenadas del punto de subida y de bajada de cada pasajero (opcionales).
 * Se completan al elegir una sugerencia o un punto en el mapa, y se usan para
 * calcular el recorrido del viaje. Las direcciones viejas sin coordenadas se
 * geocodifican al vuelo cuando se pide el recorrido.
 */
const COLUMNAS = ['origenLat', 'origenLng', 'destinoLat', 'destinoLng'];

module.exports = {
  async up(queryInterface, Sequelize) {
    for (const columna of COLUMNAS) {
      await queryInterface.addColumn('pasajeros', columna, {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    for (const columna of COLUMNAS) {
      await queryInterface.removeColumn('pasajeros', columna);
    }
  },
};
