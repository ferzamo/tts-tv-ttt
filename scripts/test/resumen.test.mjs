import assert from "node:assert/strict";
import { test } from "node:test";
import { marcarParte } from "../marcar-publicada.mjs";
import { ESTADOS, resumir } from "../resumen.mjs";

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
  cuando: "1 dic 2026, 08:06 (Europe/Madrid)",
});

test("ESTADO.md: cada parte de cada historia con su estado", () => {
  const filas = resumir(base()).split("\n").filter((l) => /^\| .* \| \d+\/\d+ \|/.test(l));
  const E = ESTADOS;
  assert.deepEqual(filas, [
    `| Título curso | 1/4 | ${E.sinTelegram} |`,
    `|  | 2/4 | ${E.telegram} |`,
    `|  | 3/4 | ${E.preparada} |`,
    `|  | 4/4 | ${E.guion} |`,
    `| Título fin | 1/2 | ${E.telegram} |`,
    `|  | 2/2 | ${E.telegram} |`,
    `| Título cancelada | 1/3 | ${E.telegram} |`,
    `|  | 2/3 | ${E.cancelada} |`,
    `|  | 3/3 | ${E.cancelada} |`,
    // La que empieza con un vídeo preparado va antes que la cola, y la cola por orden de llegada.
    `| Título empieza | 1/3 | ${E.preparada} |`,
    `|  | 2/3 | ${E.guion} |`,
    `|  | 3/3 | ${E.guion} |`,
    `| Título cola-a | 1/2 | ${E.guion} |`,
    `|  | 2/2 | ${E.guion} |`,
    `| Título cola-b | 1/3 | ${E.guion} |`,
    `|  | 2/3 | ${E.guion} |`,
    `|  | 3/3 | ${E.guion} |`,
  ]);
  assert.match(resumir(base()), /^# Estado de los vídeos\n\nActualizado el 1 dic 2026, 08:06 \(Europe\/Madrid\)\.\n/);
});

test("marcar la parte apunta si llegó a Telegram", async () => {
  const registro = { stories: [entrada("a", 3, "in-progress", [])] };
  const comun = { registro, id: "a", leerHistoria: async () => assert.fail(), ahora: new Date("2026-12-01T07:10:00Z"), zona: "Europe/Madrid" };
  await marcarParte({ ...comun, parte: 1, telegram: true });
  await marcarParte({ ...comun, parte: 2, telegram: false });
  assert.deepEqual(registro.stories[0].published.map((p) => p.telegram), [true, false]);
});
