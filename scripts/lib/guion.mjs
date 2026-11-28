// Del JSON de una parte a la lista ordenada de lo que se oye.
import { quitarEtiquetas } from "./etiquetas.mjs";

/**
 * Duración mínima de cada vídeo y palabras por parte. Medido con las voces reales:
 * ≈2,43 palabras/s hablando, y con las pausas N palabras ≈ N/2,43 + 9 s.
 * 160-200 palabras ≈ 75-91 s: dentro del ideal de 65-90 s y con margen sobre los 60 s.
 */
export const DURACION_MINIMA = 60;
export const PALABRAS_MIN = 160;
export const PALABRAS_MAX = 200;

/**
 * Lo que se oye, en orden: el hook, el resumen (desde la parte 2) y las líneas de cada escena.
 * El hook y el resumen pertenecen visualmente a la escena 0.
 */
export const lineasDeParte = (parte) => {
  const lineas = [{ kind: "hook", speaker: "narrator", text: parte.hook, expression: null, scene: 0, line: null }];
  if (parte.recap && parte.recap.trim()) {
    lineas.push({ kind: "recap", speaker: "narrator", text: parte.recap.trim(), expression: null, scene: 0, line: null });
  }
  parte.scenes.forEach((escena, s) => {
    // Expresión vigente de cada personaje en la escena (para la etiqueta automática).
    const vigente = Object.fromEntries(escena.characters.map((c) => [c.id, c.expression]));
    escena.lines.forEach((l, i) => {
      if (l.expression) vigente[l.speaker] = l.expression;
      lineas.push({
        kind: "line",
        speaker: l.speaker,
        text: l.text,
        expression: l.expression ?? null,
        emocion: vigente[l.speaker] ?? null,
        scene: s,
        line: i,
      });
    });
  });
  return lineas;
};

export const contarPalabrasTexto = (texto) =>
  quitarEtiquetas(texto).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export const contarPalabras = (parte) => lineasDeParte(parte).reduce((n, l) => n + contarPalabrasTexto(l.text), 0);
