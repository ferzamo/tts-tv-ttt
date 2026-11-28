import assert from "node:assert/strict";
import { test } from "node:test";
import { quitarEtiquetas, textoParaVoz } from "../lib/etiquetas.mjs";
import { contarPalabrasTexto, lineasDeParte } from "../lib/guion.mjs";
import { palabrasDesdeAlineacion } from "../lib/tiempos.mjs";
import { validarParte } from "../lib/validar.mjs";
import { historiaDePrueba } from "./datos.mjs";

const alineacion = (texto) => ({
  characters: [...texto],
  character_start_times_seconds: [...texto].map((_, i) => i * 0.05),
  character_end_times_seconds: [...texto].map((_, i) => i * 0.05 + 0.04),
});

test("las etiquetas no llegan a los subtítulos ni cuentan como palabras", () => {
  const w = palabrasDesdeAlineacion(alineacion("[crying] ¿Casada? Yo te esperé... [clears throat] como una tonta."));
  assert.deepEqual(w.map((x) => x.text), ["¿Casada?", "Yo", "te", "esperé...", "como", "una", "tonta."]);
  assert.equal(quitarEtiquetas("[whispers] Nadie lo sabe [sighs]."), "Nadie lo sabe.");
  assert.equal(contarPalabrasTexto("[crying] ¿Casada? Yo te esperé."), 4);
});

test("con eleven_v4 cada línea de personaje lleva la etiqueta de su expresión", () => {
  const lineas = lineasDeParte(historiaDePrueba().parts[0]);
  const llora = lineas.find((l) => l.text.startsWith("¡Dímelo"));
  assert.equal(llora.emocion, "crying");
  assert.equal(textoParaVoz(llora, "eleven_v4"), "[crying] ¡Dímelo a la cara! ¿Desde cuándo me engañas?");
  // Si Claude ya puso una etiqueta, se respeta; al narrador no se le añade ninguna.
  assert.equal(textoParaVoz({ ...llora, text: "[shouts] ¡Dímelo!" }, "eleven_v4"), "[shouts] ¡Dímelo!");
  const narrador = lineas.find((l) => l.speaker === "narrator" && l.kind === "line");
  assert.equal(textoParaVoz(narrador, "eleven_v4"), narrador.text);
  // Un modelo sin etiquetas recibe el texto limpio.
  assert.equal(textoParaVoz({ ...llora, text: "[shouts] ¡Dímelo!" }, "eleven_multilingual_v2"), "¡Dímelo!");
});

test("la validación rechaza etiquetas mal escritas, de más o en el caption", () => {
  const h = historiaDePrueba();
  const parte = structuredClone(h.parts[0]);
  parte.scenes[0].lines[1].text = "[Llorando] Hoy empieza todo.";
  parte.scenes[1].lines[1].text = "[sad] Estás [crying] preciosa [sighs] mi amor.";
  parte.caption = "[crying] Lo que pasó. #telenovela";
  const ctx = { fondos: new Set(["iglesia", "salon-mansion"]), personajes: new Map(h.characters.map((c) => [c.id, c])), numero: 1, total: 1 };
  const err = validarParte(parte, ctx);
  assert.ok(err.some((e) => e.includes("etiqueta mal escrita [Llorando]")));
  assert.ok(err.some((e) => e.includes("como mucho 2 etiquetas")));
  assert.ok(err.some((e) => e.includes("caption no puede llevar etiquetas")));
});
