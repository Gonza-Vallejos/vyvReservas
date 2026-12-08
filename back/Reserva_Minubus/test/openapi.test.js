/**
 * La documentación OpenAPI de v1 cubre exactamente las rutas reales.
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("./helpers/setup");
const v1Router = require("../routes/v1");
const spec = require("../config/openapi.v1");

// Recorre el router de Express y arma "MÉTODO /ruta" en formato OpenAPI.
const rutasReales = () => {
  const out = new Set();
  for (const layer of v1Router.stack) {
    if (!layer.handle?.stack) continue;
    const prefix = layer.regexp.source.replace(/^\^\\\//, "/").replace(/\\\/\?\(\?=\\\/\|\$\)$/i, "").replace(/\\\//g, "/");
    for (const sub of layer.handle.stack) {
      if (!sub.route) continue;
      const path = (prefix + sub.route.path).replace(/\/$/, "").replace(/:(\w+)/g, "{$1}");
      for (const m of Object.keys(sub.route.methods)) out.add(`${m.toUpperCase()} ${path}`);
    }
  }
  return out;
};

test("cada ruta de v1 está documentada", () => {
  const documentadas = new Set();
  for (const [path, ops] of Object.entries(spec.paths)) for (const m of Object.keys(ops)) documentadas.add(`${m.toUpperCase()} ${path}`);
  // Alias que se documentan una sola vez (PUT = PATCH) o internos de Mercado Pago.
  const alias = new Set(["PUT /usuarios/{id}", "PUT /empresas/{id}", "GET /pagos/ipn", "GET /auth/abrir-app/{token}"]);
  const faltan = [...rutasReales()].filter((r) => !documentadas.has(r) && !alias.has(r));
  assert.deepEqual(faltan, []);
});

test("cada ruta documentada existe", () => {
  const reales = rutasReales();
  const sobran = [];
  for (const [path, ops] of Object.entries(spec.paths)) {
    for (const m of Object.keys(ops)) if (!reales.has(`${m.toUpperCase()} ${path}`)) sobran.push(`${m.toUpperCase()} ${path}`);
  }
  assert.deepEqual(sobran, []);
});

test("los schemas referenciados existen", () => {
  const refs = JSON.stringify(spec).match(/#\/components\/schemas\/\w+/g) || [];
  for (const r of refs) assert.ok(spec.components.schemas[r.split("/").pop()], r);
});
