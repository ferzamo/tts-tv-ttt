// Contexto de una escena (sus líneas con tiempos y dónde está cada personaje). Lo usan la imagen
// (Escena.tsx) y los efectos de sonido (Sonidos.tsx), para que todo pase en el mismo instante.
import { colocar } from "./animacion";
import { eventosLinea, type ContextoActuacion } from "./actuacion";
import type { DatosVideo } from "./tipos";

export const contextoEscena = (datos: DatosVideo, indice: number): ContextoActuacion => {
  const { tiempos } = datos;
  const escena = datos.escenas[indice];
  const tramo = tiempos.scenes[indice];
  const ts = tramo.start / tiempos.fps;
  const te = (tramo.start + tramo.frames) / tiempos.fps;
  const lineas = tiempos.lines.filter((l) => l.scene === indice);
  const base = { escena, ts, te, lineas, pos: colocar(escena) };
  return { ...base, eventos: eventosLinea(base) };
};
