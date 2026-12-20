const test = require("node:test");
const assert = require("node:assert");
const { normalize } = require("../utils/responseNormalizer");

test("normalize pasa las claves a camelCase y conserva las fechas", () => {
  const fecha = new Date("2026-12-20T13:22:48.039Z");
  const out = normalize({ fecha_pago: fecha, viaje: { fecha_viaje: "2026-12-28" }, lista: [{ creado_en: fecha }] });
  assert.ok(out.fechaPago instanceof Date);
  const json = JSON.parse(JSON.stringify(out));
  assert.strictEqual(json.fechaPago, "2026-12-20T13:22:48.039Z");
  assert.strictEqual(json.viaje.fechaViaje, "2026-12-28");
  assert.strictEqual(json.lista[0].creadoEn, "2026-12-20T13:22:48.039Z");
});
