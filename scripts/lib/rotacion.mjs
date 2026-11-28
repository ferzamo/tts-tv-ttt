// Rotación de fondos para no repetirse:
// - un fondo usado en una historia descansa durante las DESCANSO_HISTORIAS siguientes;
// - cada historia crea fondos nuevos, más cuantos menos queden disponibles.
import path from "node:path";
import { leerJSON } from "./archivos.mjs";
import { dirHistoria } from "./rutas.mjs";

/** Historias que tiene que esperar un fondo antes de volver a salir. */
export const DESCANSO_HISTORIAS = 4;
/** Lugares distintos que conviene tener a mano para una historia. */
export const LUGARES_POR_HISTORIA = 5;
/** Fondos nuevos por historia: siempre al menos 1, y como mucho 4 aunque falten. */
export const NUEVOS_MIN = 1;
export const NUEVOS_MAX = 4;

/** Fondos usados en las últimas `n` historias del registro. */
export const fondosRecientes = async (registro, n = DESCANSO_HISTORIAS) => {
  const usados = new Set();
  for (const s of registro.stories.slice(-n)) {
    let fondos = s.backgrounds;
    if (!fondos) {
      // Entradas antiguas sin la lista: se lee de su historia.json.
      const h = await leerJSON(path.join(dirHistoria(s.id), "historia.json"), null);
      fondos = h?.backgrounds ?? [];
    }
    fondos.forEach((f) => usados.add(f));
  }
  return usados;
};

/**
 * Qué fondos del catálogo puede usar la historia nueva y cuántos nuevos tiene que crear.
 * Con pocos disponibles sube el mínimo, para que haya al menos 3 lugares, y el máximo,
 * para llegar a LUGARES_POR_HISTORIA.
 */
export const planFondos = (catalogo, recientes) => {
  const disponibles = catalogo.filter((f) => !recientes.has(f.id));
  const descansando = catalogo.filter((f) => recientes.has(f.id));
  const max = Math.min(NUEVOS_MAX, Math.max(2, LUGARES_POR_HISTORIA - disponibles.length));
  const min = Math.min(max, Math.max(NUEVOS_MIN, 3 - disponibles.length));
  return { disponibles, descansando, min, max };
};
