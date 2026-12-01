import assert from "node:assert/strict";
import { test } from "node:test";
import { marcarParte } from "../marcar-publicada.mjs";
import { resumir } from "../resumen.mjs";

const historia = (id, partes, extra = {}) => ({ id, title: `Título ${id}`, theme: "horoscopo", parts: Array.from({ length: partes }, (_, i) => ({ part: i + 1 })), ...extra });
const pub = (part, telegram) => ({ part, date: "2026-12-01", at: `2026-12-01T0${part}:00:00Z`, telegram });
const entrada = (id, parts, status, published) => ({ id, title: `Título ${id}`, theme: "telenovela", parts, status, published });

const base = () => ({
  registro: {
    stories: [
      entrada("curso", 4, "in-progress", [pub(1, false), pub(2, true)]),
      entrada("fin", 2, "finished", [pub(1, true), pub(2, true)]),
      entrada("cancelada", 3, "cancelled", [pub(1, true)]),
    ],
  },
  historias: [
    historia("cola-b", 3, { queued: "2026-12-01T02:00:00Z" }),
    historia("cola-a", 2, { queued: "2026-12-01T01:00:00Z" }),
    historia("empieza", 3, { queued: "2026-11-30T00:00:00Z" }),
  ],
  // La 2 de "fin" ya está publicada (falló su borrado): no cuenta como preparada.
  preparados: [{ historia: "curso", parte: 3 }, { historia: "empieza", parte: 1 }, { historia: "fin", parte: 2 }],
  temas: new Map([["telenovela", "Telenovela"], ["horoscopo", "Horóscopo"]]),
  alDia: 3,
  cuando: "1 dic 2026, 08:06 (Europe/Madrid)",
});

test("ESTADO.md: publicados, Telegram, preparados y solo guion", () => {
  const md = resumir(base());
  assert.match(md, /\| Publicados \| \*\*5\*\* \|/);
  assert.match(md, /\| …que llegaron a Telegram \| \*\*4\*\* \|/);
  assert.match(md, /\| Con guion \+ audio \+ vídeo \| \*\*7\*\*/);
  assert.match(md, /esperando su franja \| \*\*2\*\* \(0,7 días\) \|/);
  // En curso: la 4 de "curso" y la 2 y 3 de "empieza" (su 1 está preparada); cola: 3 + 2.
  assert.match(md, /\| Solo guion \(y dibujos\) \| \*\*8\*\* partes: 3 de historias en curso \+ 5 de la cola \(2,7 días\) \|/);
  assert.match(md, /\| Título curso \| Telenovela \| 1 \(sin Telegram\), 2 \| 3 \| 4 \|/);
  assert.match(md, /\| Título empieza \| Horóscopo \| — \| 1 \| 2, 3 \|/);
  assert.match(md, /- Título fin · Telenovela · 2 partes\n/);
  assert.match(md, /- Título cancelada · Telenovela · publicadas: 1; no saldrán: 2, 3/);
  // La cola, por orden de llegada y sin la que ya empieza con un vídeo preparado.
  assert.match(md, /1\. Título cola-a · Horóscopo · 2 partes\n2\. Título cola-b · Horóscopo · 3 partes\n/);
  assert.doesNotMatch(md, /\d\. Título empieza/);
});

test("ESTADO.md sin cola ni historias en curso", () => {
  const md = resumir({ ...base(), registro: { stories: [] }, historias: [], preparados: [] });
  assert.match(md, /## En curso\n\nNinguna\./);
  assert.match(md, /Vacía: encola más/);
  assert.match(md, /\| Publicados \| \*\*0\*\* \|/);
});

test("marcar la parte apunta si llegó a Telegram", async () => {
  const registro = { stories: [entrada("a", 3, "in-progress", [])] };
  const comun = { registro, id: "a", leerHistoria: async () => assert.fail(), ahora: new Date("2026-12-01T07:10:00Z"), zona: "Europe/Madrid" };
  await marcarParte({ ...comun, parte: 1, telegram: true });
  await marcarParte({ ...comun, parte: 2, telegram: false });
  assert.deepEqual(registro.stories[0].published.map((p) => p.telegram), [true, false]);
});
