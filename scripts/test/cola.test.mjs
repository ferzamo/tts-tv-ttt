import assert from "node:assert/strict";
import { test } from "node:test";
import { ordenarCola } from "../lib/cola.mjs";
import { conCola, entradaRegistro, historiasEnCurso, historiasVigentes } from "../lib/registro.mjs";
import { fondosRecientes } from "../lib/rotacion.mjs";

const historia = (id, queued, extra = {}) => ({
  id,
  theme: "telenovela",
  title: id,
  synopsis: "…",
  tropes: [],
  setting: "…",
  created: "2026-12-01",
  narrator: { voiceId: `narrador-${id}` },
  characters: [{ name: `Ana ${id}` }],
  backgrounds: [`fondo-${id}`],
  parts: [{ part: 1 }, { part: 2 }],
  ...(queued ? { queued } : {}),
  ...extra,
});

test("la cola son las encoladas que aún no están en el registro, de la más antigua a la más nueva", () => {
  const registro = { stories: [entradaRegistro(historia("empezada", "2026-11-30T09:00:00Z"))] };
  const cola = ordenarCola(
    [
      historia("segunda", "2026-11-30T12:00:00Z"),
      historia("empezada", "2026-11-30T09:00:00Z"),
      historia("de-la-api", null),
      historia("primera", "2026-11-30T10:00:00Z"),
      null,
    ],
    registro,
  );
  assert.deepEqual(cola.map((h) => h.id), ["primera", "segunda"]);
});

test("con la cola, las encoladas cuentan para no repetir pero no están en curso", async () => {
  const registro = { stories: [entradaRegistro(historia("en-curso", null))] };
  const todo = conCola(registro, [historia("encolada", "2026-11-30T10:00:00Z")]);
  assert.deepEqual(historiasVigentes(todo).map((s) => s.id), ["en-curso", "encolada"]);
  assert.deepEqual(historiasEnCurso(todo).map((s) => s.id), ["en-curso"]);
  assert.equal(todo.stories.at(-1).status, "queued");
  assert.equal(todo.stories.at(-1).narrator, "narrador-encolada");
  // Sus fondos descansan como los de cualquier historia reciente.
  assert.deepEqual([...(await fondosRecientes(todo))].sort(), ["fondo-en-curso", "fondo-encolada"]);
  // No toca el registro de verdad.
  assert.equal(registro.stories.length, 1);
});

test("al empezarla, su entrada del registro es como la de una historia nueva", () => {
  const e = entradaRegistro(historia("encolada", "2026-11-30T10:00:00Z"));
  assert.equal(e.status, "in-progress");
  assert.deepEqual(e.published, []);
  assert.equal(e.parts, 2);
  assert.deepEqual(e.characters, ["Ana encolada"]);
});
