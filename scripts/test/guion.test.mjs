import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { contarPalabras, lineasDeParte } from "../lib/guion.mjs";
import { siluetaGenerica, validarSvgFondo, validarSvgPersonaje } from "../lib/svg.mjs";
import { montarTiempos, palabrasDesdeAlineacion, tiemposSimulados } from "../lib/tiempos.mjs";
import { nombreDePila, validarParte } from "../lib/validar.mjs";

const ejemplo = JSON.parse(fs.readFileSync(new URL("../../ejemplo/historia.json", import.meta.url), "utf8"));
const parte = ejemplo.parts[0];

test("el hook se oye primero y el resumen solo desde la parte 2", () => {
  const l = lineasDeParte(parte);
  assert.equal(l[0].kind, "hook");
  assert.equal(l[1].kind, "line");
  const l2 = lineasDeParte({ ...parte, recap: "Antes: Sebastián dijo otro nombre." });
  assert.equal(l2[1].kind, "recap");
  assert.ok(contarPalabras(parte) > 150);
});

test("agrupa la alineación de ElevenLabs en palabras", () => {
  const al = {
    characters: [..."¡Hola, mi amor!"],
    character_start_times_seconds: [..."¡Hola, mi amor!"].map((_, i) => i * 0.1),
    character_end_times_seconds: [..."¡Hola, mi amor!"].map((_, i) => i * 0.1 + 0.08),
  };
  const w = palabrasDesdeAlineacion(al);
  assert.deepEqual(w.map((x) => x.text), ["¡Hola,", "mi", "amor!"]);
  assert.ok(Math.abs(w[1].start - 0.7) < 1e-9);
});

test("la línea de tiempo pone pausas, portada mínima de 2 s y 2 s de cierre", () => {
  const t = tiemposSimulados(parte);
  assert.equal(t.fps, 30);
  assert.equal(t.scenes.length, parte.scenes.length);
  assert.equal(t.scenes[0].start, 0);
  assert.ok(t.hookEndFrame >= 60);
  const primeraTrasHook = t.lines[1];
  assert.ok(primeraTrasHook.start >= 2.0);
  const ultima = t.lines[t.lines.length - 1];
  assert.ok(Math.abs(t.duration - (ultima.end + 2)) < 0.01);
  // Las escenas cubren todo el vídeo sin huecos.
  const fin = t.scenes.reduce((n, s) => (assert.equal(s.start, n), n + s.frames), 0);
  assert.equal(fin, t.durationInFrames);
});

test("pausa más larga entre escenas que entre líneas", () => {
  const items = [
    { kind: "hook", speaker: "narrator", scene: 0, line: null, text: "a", words: [{ text: "a", start: 0, end: 2.5 }], duracion: 2.6 },
    { kind: "line", speaker: "narrator", scene: 0, line: 0, text: "b", words: [{ text: "b", start: 0, end: 1 }], duracion: 1.1 },
    { kind: "line", speaker: "x", scene: 0, line: 1, text: "c", words: [{ text: "c", start: 0, end: 1 }], duracion: 1.1 },
    { kind: "line", speaker: "x", scene: 1, line: 0, text: "d", words: [{ text: "d", start: 0, end: 1 }], duracion: 1.1 },
  ];
  const t = montarTiempos(items);
  const [, b, c, d] = t.lines;
  assert.ok(Math.abs(c.start - b.end - 0.3) < 0.01);
  assert.ok(Math.abs(d.start - c.end - 0.6) < 0.01);
});

test("contrato SVG: acepta los del repo y rechaza lo prohibido", () => {
  for (const id of ["valeria", "sebastian"]) {
    assert.deepEqual(validarSvgPersonaje(fs.readFileSync(new URL(`../../ejemplo/personajes/${id}.svg`, import.meta.url), "utf8")), []);
  }
  assert.deepEqual(validarSvgPersonaje(siluetaGenerica({ colors: { skin: "#c98f68" }, gender: "female" })), []);
  assert.deepEqual(validarSvgFondo(fs.readFileSync(new URL("../../assets/fondos/iglesia.svg", import.meta.url), "utf8")), []);
  const malo = '<svg viewBox="0 0 600 800"><g id="pelo-detras"/><g id="cuerpo"><image href="http://x"/></g><g id="pelo-delante"/></svg>';
  const err = validarSvgPersonaje(malo);
  assert.ok(err.some((e) => e.includes("<image>")));
  assert.ok(err.some((e) => e.includes("Falta la cara")));
});

test("validación de partes: hablantes sin voz, posiciones y zoom", () => {
  const personajes = new Map(ejemplo.characters.map((c) => [c.id, c]));
  const ctx = { fondos: new Set(["iglesia", "salon-mansion"]), personajes, numero: 1, total: 1 };
  assert.deepEqual(validarParte(parte, ctx), []);
  const mala = structuredClone(parte);
  mala.scenes[1].characters[1].position = "left";
  mala.scenes[2].cameraTarget = null;
  personajes.set("sebastian", { ...personajes.get("sebastian"), voiceSlot: null });
  const err = validarParte(mala, ctx);
  assert.ok(err.some((e) => e.includes("misma posición")));
  assert.ok(err.some((e) => e.includes("dramatic-zoom")));
  assert.ok(err.some((e) => e.includes("no tiene voz")));
});

test("nombres repetidos se comparan por nombre de pila", () => {
  assert.equal(nombreDePila("Doña Victoria Arango"), "victoria");
  assert.equal(nombreDePila("Sebastián"), "sebastian");
});
