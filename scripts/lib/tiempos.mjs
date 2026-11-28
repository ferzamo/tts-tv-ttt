// Línea de tiempo del vídeo: las líneas una detrás de otra, con sus palabras en tiempo global.
import { quitarEtiquetas } from "./etiquetas.mjs";
import { lineasDeParte } from "./guion.mjs";

export const FPS = 30;
export const INICIO = 0.15;
export const PAUSA_LINEA = 0.3;
export const PAUSA_ESCENA = 0.6;
export const MARGEN_FINAL = 2.0;
/** La portada con el hook dura al menos esto. */
export const HOOK_MIN = 2.0;

const r3 = (x) => Math.round(x * 1000) / 1000;

/**
 * Agrupa la alineación por caracteres de ElevenLabs (`alignment`, que respeta el texto
 * original) en palabras separadas por espacios: `{ text, start, end }` en segundos locales.
 * Las etiquetas de interpretación ([crying]…) no se leen y se descartan.
 */
export const palabrasDesdeAlineacion = (al) => {
  const palabras = [];
  let actual = null;
  let enEtiqueta = false;
  al.characters.forEach((ch, i) => {
    if (ch === "[") enEtiqueta = true;
    if (enEtiqueta || /\s/.test(ch)) {
      if (ch === "]") enEtiqueta = false;
      if (actual) palabras.push(actual);
      actual = null;
      return;
    }
    if (!actual) actual = { text: "", start: al.character_start_times_seconds[i], end: al.character_end_times_seconds[i] };
    actual.text += ch;
    actual.end = al.character_end_times_seconds[i];
  });
  if (actual) palabras.push(actual);
  return palabras;
};

/** Tiempos inventados (≈2,7 palabras/s) para previsualizar sin gastar en ElevenLabs. */
export const palabrasSimuladas = (texto) => {
  const palabras = [];
  let t = 0;
  for (const w of quitarEtiquetas(texto).split(/\s+/).filter(Boolean)) {
    const dur = 0.06 * w.length + 0.07;
    palabras.push({ text: w, start: r3(t), end: r3(t + dur) });
    t += dur + 0.03 + (/[.!?…]$/.test(w) ? 0.3 : /[,;:]$/.test(w) ? 0.15 : 0);
  }
  return palabras;
};

/**
 * Monta la línea de tiempo. `items` son las líneas de `lineasDeParte` con
 * `{ file, duracion, words }` (palabras en segundos locales de su mp3).
 */
export const montarTiempos = (items, { fps = FPS, simulado = false } = {}) => {
  let t = INICIO;
  const lines = [];
  items.forEach((it, i) => {
    const start = t;
    const finHabla = it.words.length ? it.words[it.words.length - 1].end : it.duracion;
    const dur = Math.min(it.duracion ?? finHabla + 0.12, finHabla + 0.12);
    const end = start + dur;
    lines.push({
      file: it.file ?? null,
      kind: it.kind,
      speaker: it.speaker,
      scene: it.scene,
      line: it.line,
      text: quitarEtiquetas(it.text),
      expression: it.expression ?? null,
      start: r3(start),
      end: r3(end),
      words: it.words.map((w) => ({ text: w.text, start: r3(start + w.start), end: r3(start + w.end) })),
    });
    const sig = items[i + 1];
    if (!sig) return;
    if (it.kind === "hook") t = Math.max(end + 0.45, HOOK_MIN + 0.1);
    else t = end + (sig.scene !== it.scene ? PAUSA_ESCENA : PAUSA_LINEA);
  });

  const finHabla = lines[lines.length - 1].end;
  const duracion = finHabla + MARGEN_FINAL;
  const durationInFrames = Math.ceil(duracion * fps);
  const hook = lines.find((l) => l.kind === "hook");
  const hookEndFrame = Math.round(Math.max(HOOK_MIN, (hook?.end ?? 0) + 0.15) * fps);
  const finalStartFrame = Math.round((finHabla + 0.35) * fps);

  const nEscenas = Math.max(...lines.map((l) => l.scene)) + 1;
  const inicios = [];
  for (let s = 0; s < nEscenas; s++) {
    if (s === 0) {
      inicios.push(0);
      continue;
    }
    const primera = lines.find((l) => l.scene === s);
    if (!primera) throw new Error(`La escena ${s + 1} no tiene líneas`);
    inicios.push(Math.round((primera.start - PAUSA_ESCENA / 2) * fps));
  }
  const scenes = inicios.map((start, s) => ({ start, frames: (inicios[s + 1] ?? durationInFrames) - start }));

  return { fps, durationInFrames, duration: r3(duracion), hookEndFrame, finalStartFrame, simulado, scenes, lines };
};

export const tiemposSimulados = (parte) =>
  montarTiempos(
    lineasDeParte(parte).map((l) => {
      const words = palabrasSimuladas(l.text);
      return { ...l, file: null, words, duracion: (words[words.length - 1]?.end ?? 0) + 0.1 };
    }),
    { simulado: true },
  );
