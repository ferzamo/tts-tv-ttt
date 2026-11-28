import assert from "node:assert/strict";
import { test } from "node:test";
import { diaLogico, horasDesdeInicio } from "../lib/dia.mjs";
import { decidir } from "../toca-hoy.mjs";

const Z = "Europe/Madrid";
const conPublicada = (date) => ({ stories: [{ published: [{ part: 1, date }] }] });
const vacio = { stories: [] };

test("la ventana son la hora configurada y las dos siguientes (hora de Madrid)", () => {
  // 1 de diciembre: Madrid está en UTC+1.
  assert.equal(decidir({ ahora: new Date("2026-12-01T07:17:00Z"), hora: 9, zona: Z, registro: vacio }).toca, false); // 08:17
  assert.equal(decidir({ ahora: new Date("2026-12-01T08:17:00Z"), hora: 9, zona: Z, registro: vacio }).toca, true); // 09:17
  assert.equal(decidir({ ahora: new Date("2026-12-01T10:17:00Z"), hora: 9, zona: Z, registro: vacio }).toca, true); // 11:17
  assert.equal(decidir({ ahora: new Date("2026-12-01T11:17:00Z"), hora: 9, zona: Z, registro: vacio }).toca, false); // 12:17
});

test("respeta el horario de verano", () => {
  // 1 de julio: Madrid está en UTC+2, así que las 09:17 son las 07:17 UTC.
  assert.equal(horasDesdeInicio(new Date("2026-07-01T07:17:00Z"), 9, Z), 0);
});

test("como mucho un vídeo al día", () => {
  const ahora = new Date("2026-12-01T09:17:00Z");
  assert.equal(decidir({ ahora, hora: 9, zona: Z, registro: conPublicada("2026-12-01") }).toca, false);
  assert.equal(decidir({ ahora, hora: 9, zona: Z, registro: conPublicada("2026-11-30") }).toca, true);
});

test("lanzado a mano genera siempre", () => {
  const r = decidir({ ahora: new Date("2026-12-01T03:00:00Z"), hora: 9, zona: Z, registro: conPublicada("2026-12-01"), evento: "workflow_dispatch" });
  assert.equal(r.toca, true);
});

test("si la ventana cruza la medianoche, la ejecución de las 00:xx cuenta para el día anterior", () => {
  const madrugada = new Date("2026-12-01T23:17:00Z"); // 00:17 del día 2 en Madrid
  assert.equal(diaLogico(madrugada, 23, Z), "2026-12-01");
  assert.equal(decidir({ ahora: madrugada, hora: 23, zona: Z, registro: conPublicada("2026-12-01") }).toca, false);
});
