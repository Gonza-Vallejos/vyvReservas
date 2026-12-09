/**
 * Cuentas eliminadas en este proceso: sus sesiones dejan de valer al instante.
 * El token dura 2 horas y no se consulta la base en cada request; esto cubre
 * el caso de un token copiado antes de eliminar la cuenta. Si el servidor se
 * reinicia, la lista se pierde, pero la cuenta ya quedó anonimizada y sin contraseña.
 */
const eliminadas = new Set();

module.exports = {
  marcar: (id) => eliminadas.add(Number(id)),
  estaEliminada: (id) => eliminadas.has(Number(id)),
};
