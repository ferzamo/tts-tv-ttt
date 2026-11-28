import assert from "node:assert/strict";
import { test } from "node:test";
import { cargarVoces, elegirCandidatas, elegirNarrador } from "../lib/voces.mjs";
import { validarHistoria } from "../lib/validar.mjs";

test("voces.json se carga y tiene narradores y voces", async () => {
  const v = await cargarVoces();
  assert.ok(v.narrators.length >= 2);
  assert.ok(v.voices.length >= 10);
});

test("el narrador no repite el de la historia anterior", async () => {
  const v = await cargarVoces();
  for (const anterior of v.narrators.map((n) => n.voice_id)) {
    for (let i = 0; i < 20; i++) assert.notEqual(elegirNarrador(v, anterior).voice_id, anterior);
  }
});

test("las candidatas son 5 de cada género, sin repetir y cambian entre historias", async () => {
  const v = await cargarVoces();
  const a = elegirCandidatas(v);
  assert.equal(a.filter((x) => x.genero === "female").length, 5);
  assert.equal(a.filter((x) => x.genero === "male").length, 5);
  assert.equal(new Set(a.map((x) => x.id)).size, a.length);
  assert.deepEqual(a.map((x) => x.slot), a.map((_, i) => `VOZ_${i + 1}`));
  const vistas = new Set();
  for (let i = 0; i < 30; i++) elegirCandidatas(v).forEach((x) => vistas.add(x.id));
  assert.ok(vistas.size > 15, "el sorteo debería ir recorriendo el catálogo");
});

test("una voz solo puede ir a un personaje de su mismo género", () => {
  const voces = [
    { slot: "VOZ_1", genero: "female" },
    { slot: "VOZ_2", genero: "male" },
  ];
  const h = {
    title: "Prueba",
    characters: [
      { id: "ana", name: "Ana", gender: "female", colors: {}, voiceSlot: "VOZ_2" },
      { id: "luis", name: "Luis", gender: "male", colors: {}, voiceSlot: "VOZ_1" },
    ],
    newBackgrounds: [],
    parts: [],
  };
  const plan = { disponibles: [], descansando: [], min: 0, max: 4 };
  const err = validarHistoria(h, { cat: { fondos: [] }, voces, partes: { min: 0, max: 6 }, registro: { stories: [] }, plan });
  assert.ok(err.some((e) => e.includes("Ana es mujer y la voz VOZ_2 es de hombre")));
  assert.ok(err.some((e) => e.includes("Luis es hombre y la voz VOZ_1 es de mujer")));
});
