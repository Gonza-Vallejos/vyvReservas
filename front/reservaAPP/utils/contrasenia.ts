/** Requisitos de contraseña: los mismos que valida la API (validators/password.js). */
export const REQUISITOS_CONTRASENIA: { texto: string; ok: (c: string) => boolean }[] = [
  { texto: "Al menos 8 caracteres", ok: (c) => c.length >= 8 && c.length <= 64 },
  { texto: "Una mayúscula", ok: (c) => /[A-Z]/.test(c) },
  { texto: "Una minúscula", ok: (c) => /[a-z]/.test(c) },
  { texto: "Un número", ok: (c) => /\d/.test(c) },
  { texto: "Un símbolo (!@#$…)", ok: (c) => /[^A-Za-z0-9]/.test(c) },
];

export const contraseniaValida = (c: string) => REQUISITOS_CONTRASENIA.every((r) => r.ok(c));
