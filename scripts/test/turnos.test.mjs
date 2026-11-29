import assert from "node:assert/strict";
import { test } from "node:test";
import { elegirNarrador } from "../lib/voces.mjs";
import { cerrarTerminadas, planificar, siguienteParte, ultimaPublicada } from "../lib/registro.mjs";

const historia = (id, parts, publicadas = []) => ({
  id,
  title: id,
  parts,
  status: "in-progress",
  published: publicadas.map(([part, at]) => ({ part, date: at.slice(0, 10), hora: null, at })),
});

/** Simula la publicación de la parte que toca, como diario.mjs + marcar-publicada.mjs. */
const publicar = (registro, entrada, at) => {
  entrada.published.push({ part: siguienteParte(entrada), date: at.slice(0, 10), hora: null, at });
  if (entrada.published.length >= entrada.parts) entrada.status = "finished";
};

test("los vídeos se turnan entre como mucho 3 historias, sin repetir dos seguidos", () => {
  // Como ahora: una historia a medias (partes 1 y 2 de 4, sin `at` en las antiguas).
  const registro = {
    stories: [
      {
        ...historia("cartas", 4),
        published: [
          { part: 1, date: "2026-11-28" },
          { part: 2, date: "2026-11-28", hora: 16 },
        ],
      },
    ],
  };
  const secuencia = [];
  let n = 0;
  for (let dia = 29; dia <= 30 + 5; dia++) {
    for (const hora of [8, 12, 16]) {
      cerrarTerminadas(registro);
      const plan = planificar(registro);
      let entrada = plan.entrada;
      if (plan.nueva) {
        entrada = historia(`nueva${++n}`, 3);
        registro.stories.push(entrada);
      }
      publicar(registro, entrada, `2026-${dia > 30 ? 12 : 11}-${String(dia > 30 ? dia - 30 : dia).padStart(2, "0")}T${String(hora - 1).padStart(2, "0")}:05:00Z`);
      secuencia.push(entrada.id);
      const enCurso = registro.stories.filter((s) => s.status === "in-progress");
      assert.ok(enCurso.length <= 3, `más de 3 historias a la vez: ${enCurso.map((s) => s.id)}`);
    }
  }
  // Primero se llena hasta 3 historias; la que estaba a medias sigue en su turno.
  assert.deepEqual(secuencia.slice(0, 6), ["nueva1", "nueva2", "cartas", "nueva1", "nueva2", "cartas"]);
  for (let i = 1; i < secuencia.length; i++) assert.notEqual(secuencia[i], secuencia[i - 1], `dos seguidos de ${secuencia[i]}`);
  // Cada historia publica sus partes en orden y termina; al terminar entra una nueva.
  assert.equal(registro.stories.find((s) => s.id === "cartas").status, "finished");
  assert.ok(n >= 4);
  // Tres vídeos al día: en cada día salen tres historias distintas una vez que hay tres en curso.
  for (let d = 1; d < secuencia.length / 3; d++) assert.equal(new Set(secuencia.slice(d * 3, d * 3 + 3)).size, 3);
});

test("una historia creada que no llegó a publicarse se reintenta antes de empezar otra", () => {
  const registro = {
    stories: [historia("a", 3, [[1, "2026-11-29T07:05:00Z"]]), historia("rota", 3)],
  };
  assert.equal(planificar(registro).entrada.id, "rota");
  assert.equal(ultimaPublicada(registro).id, "a");
});

test("con 3 en curso toca la que lleva más tiempo sin publicar, nunca la del último vídeo", () => {
  const registro = {
    stories: [
      historia("a", 4, [[1, "2026-11-29T07:05:00Z"]]),
      historia("b", 4, [[1, "2026-11-29T11:05:00Z"]]),
      historia("c", 4, [[1, "2026-11-29T15:05:00Z"]]),
    ],
  };
  assert.equal(planificar(registro).entrada.id, "a");
  // Si la más antigua es justo la del último vídeo (p. ej. se publicó a mano), se salta.
  registro.stories[0].published.push({ part: 2, date: "2026-11-30", at: "2026-11-30T07:05:00Z" });
  assert.equal(planificar(registro).entrada.id, "b");
  // Al terminar una, hay hueco para una nueva.
  registro.stories[1].parts = 1;
  assert.ok(cerrarTerminadas(registro));
  assert.equal(registro.stories[1].status, "finished");
  assert.ok(planificar(registro).nueva);
});

test("el narrador no repite el de la historia anterior y evita los de las que están en curso", () => {
  const voces = { narrators: [{ voice_id: "n1" }, { voice_id: "n2" }, { voice_id: "n3" }] };
  for (const azar of [0, 0.5, 0.99]) {
    assert.equal(elegirNarrador(voces, ["n1", "n2"], () => azar).voice_id, "n3");
    assert.notEqual(elegirNarrador(voces, ["n1", "n2", "n3"], () => azar).voice_id, "n1");
    assert.notEqual(elegirNarrador(voces, "n2", () => azar).voice_id, "n2");
  }
});

test("una historia cancelada no se continúa y deja su hueco", () => {
  const registro = {
    stories: [
      historia("a", 4, [[1, "2026-11-29T07:05:00Z"]]),
      historia("b", 4, [[1, "2026-11-29T11:05:00Z"]]),
      { ...historia("animal", 4, [[1, "2026-11-29T15:05:00Z"]]), status: "cancelled" },
    ],
  };
  // Con la cancelada fuera, solo hay 2 en curso: toca empezar una nueva.
  assert.ok(planificar(registro).nueva);
  registro.stories.push(historia("c", 4, [[1, "2026-11-29T16:05:00Z"]]));
  assert.equal(planificar(registro).entrada.id, "a");
  assert.equal(cerrarTerminadas(registro), false);
  assert.equal(registro.stories[2].status, "cancelled");
});
