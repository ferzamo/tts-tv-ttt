import { escribirJSON, leerJSON } from "./archivos.mjs";
import { REGISTRO } from "./rutas.mjs";

export const leerRegistro = () => leerJSON(REGISTRO, { stories: [] });
export const guardarRegistro = (registro) => escribirJSON(REGISTRO, registro);

/** La historia en curso es la que tiene status "in-progress". */
export const historiaEnCurso = (registro) => registro.stories.find((s) => s.status === "in-progress") ?? null;

/** Primera parte que aún no se ha publicado. */
export const siguienteParte = (entrada) => {
  const hechas = new Set(entrada.published.map((p) => p.part));
  for (let n = 1; n <= entrada.parts; n++) if (!hechas.has(n)) return n;
  return null;
};
