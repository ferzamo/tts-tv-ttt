import assert from "node:assert/strict";
import { test } from "node:test";
import { esVacia } from "../limpiar-ejecuciones.mjs";

const AHORA = Date.parse("2026-11-29T18:00:00Z");
const run = (extra) => ({
  id: 1,
  event: "schedule",
  status: "completed",
  conclusion: "success",
  run_started_at: "2026-11-29T15:00:00Z",
  updated_at: "2026-11-29T15:00:25Z",
  ...extra,
});

test("solo se borran las comprobaciones programadas vacías, terminadas hace más de una hora", () => {
  assert.equal(esVacia(run(), AHORA), true);
  assert.equal(esVacia(run({ conclusion: "cancelled", updated_at: "2026-11-29T15:00:01Z" }), AHORA), true);
  // Las que generan vídeo tardan minutos.
  assert.equal(esVacia(run({ updated_at: "2026-11-29T15:11:00Z" }), AHORA), false);
  // Las que fallan, las lanzadas a mano, las recientes y la propia se quedan.
  assert.equal(esVacia(run({ conclusion: "failure" }), AHORA), false);
  assert.equal(esVacia(run({ event: "workflow_dispatch" }), AHORA), false);
  assert.equal(esVacia(run({ updated_at: "2026-11-29T17:30:00Z", run_started_at: "2026-11-29T17:29:40Z" }), AHORA), false);
  assert.equal(esVacia(run({ status: "in_progress" }), AHORA), false);
  assert.equal(esVacia(run(), AHORA, 1), false);
});
