import assert from "node:assert/strict";
import { test } from "node:test";
import { DESCANSO_HISTORIAS, fondosRecientes, planFondos } from "../lib/rotacion.mjs";
import { validarHistoria } from "../lib/validar.mjs";
import { historiaDePrueba } from "./datos.mjs";

const catalogo = (ids) => ids.map((id) => ({ id, description: id }));

test("un fondo descansa durante las 4 historias siguientes", async () => {
  assert.equal(DESCANSO_HISTORIAS, 4);
  const registro = { stories: ["a", "b", "c", "d", "e"].map((f, i) => ({ id: `h${i}`, backgrounds: [f] })) };
  const recientes = await fondosRecientes(registro);
  assert.deepEqual([...recientes].sort(), ["b", "c", "d", "e"]); // "a" ya puede volver
});

test("cuantos menos fondos disponibles, más fondos nuevos", () => {
  const cat = catalogo(["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"]);
  const holgado = planFondos(cat, new Set(["a", "b", "c", "d", "e", "f"]));
  assert.equal(holgado.disponibles.length, 5);
  assert.deepEqual([holgado.min, holgado.max], [1, 2]);
  const justo = planFondos(cat, new Set(["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"]));
  assert.deepEqual([justo.min, justo.max], [2, 4]);
  const nada = planFondos(cat, new Set(cat.map((f) => f.id)));
  assert.deepEqual([nada.min, nada.max], [3, 4]);
});

test("la validación rechaza fondos que descansan y exige los fondos nuevos del plan", () => {
  const h = historiaDePrueba();
  h.newBackgrounds = [];
  const cat = { fondos: catalogo(["iglesia", "salon-mansion", "playa-atardecer"]) };
  const plan = planFondos(cat.fondos, new Set(["salon-mansion"]));
  const voces = [
    { slot: "VOZ_1", genero: "female" },
    { slot: "VOZ_2", genero: "male" },
  ];
  const err = validarHistoria(h, { cat, voces, partes: { min: 1, max: 6 }, registro: { stories: [] }, plan });
  assert.ok(err.some((e) => e.includes('"salon-mansion" está descansando')));
  assert.ok(err.some((e) => e.includes("fondos nuevos y deben ser entre")));
});
