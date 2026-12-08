/**
 * Columna NUMERIC que la API sigue exponiendo como número.
 * Postgres devuelve NUMERIC como string para no perder precisión; para montos
 * de 2 decimales Number es seguro y evita que el front concatene strings.
 */
const decimalField = (DataTypes, field, { precision = 12, scale = 2, ...opts } = {}) => ({
  type: DataTypes.DECIMAL(precision, scale),
  ...opts,
  get() {
    const value = this.getDataValue(field);
    return value === null || value === undefined ? value : Number(value);
  },
});

module.exports = { decimalField };
