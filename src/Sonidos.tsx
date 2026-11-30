// Efectos de sonido: cada uno suena cuando pasa algo en el vídeo (el gancho, una bofetada, una
// transición con barrido, el zoom dramático, un objeto que se saca…). Los momentos salen de los
// mismos cálculos que la imagen (contextoEscena), así que el golpe suena cuando se ve.
// Los mp3 son una biblioteca fija (assets/efectos, scripts/efectos.mjs); si falta alguno, ese
// efecto no suena.
import React, { useMemo } from "react";
import { Html5Audio, Sequence, staticFile } from "remotion";
import { golpesEscena } from "./animacion";
import { empujonesLinea, golpesLinea, reacciones } from "./actuacion";
import { contextoEscena } from "./contexto";
import { transicionDe } from "./Efectos";
import type { DatosVideo } from "./tipos";

export type Sonido = { id: string; t: number };

/** Sonido de cada objeto al sacarlo (los que no están aquí no suenan). */
const SONIDO_OBJETO: Record<string, string> = {
  phone: "movil",
  letter: "papel",
  document: "papel",
  photo: "papel",
  ring: "anillo",
  "wine-glass": "copa",
};

/** Las reacciones que llevan golpe de efecto. */
const REACCIONES_FUERTES = new Set(["surprised", "angry", "crying", "sad"]);

/** Dos efectos no suenan a menos de esto: se queda el más importante. */
const SEPARACION = 0.6;
/** Los golpes dramáticos (gancho, reacciones, revelación, «Continuará») se dejan sitio entre sí. */
const GOLPES = new Set(["impacto", "revelacion", "continuara"]);
const HUECO_GOLPES = 3;
/** El mismo sonido de objeto no se repite tan seguido (el móvil que se saca en dos escenas seguidas). */
const HUECO_REPETIDO = 6;
const DE_OBJETO = new Set(Object.values(SONIDO_OBJETO));
const PRIORIDAD: Record<string, number> = {
  bofetada: 9, revelacion: 8, continuara: 8, aparicion: 7, caida: 6, empujon: 6,
  impacto: 4, anillo: 3, movil: 3, papel: 2, copa: 2, destello: 2, barrido: 1,
};

/** Todos los efectos del vídeo con su instante (segundos), entre los disponibles. */
export const sonidosVideo = (datos: DatosVideo, disponibles: Set<string>): Sonido[] => {
  const { tiempos } = datos;
  const todos: Sonido[] = [{ id: "impacto", t: 0.05 }];
  datos.escenas.forEach((escena, i) => {
    const ctx = contextoEscena(datos, i);
    if (i > 0) {
      const entrada = transicionDe(datos.escenas, i);
      if (entrada === "swipe") todos.push({ id: "barrido", t: ctx.ts - 0.05 });
      if (entrada === "flash") todos.push({ id: "destello", t: ctx.ts });
    }
    if (escena.camera === "dramatic-zoom" && escena.cameraTarget && ctx.pos[escena.cameraTarget]) {
      const primera = ctx.lineas.find((l) => l.speaker === escena.cameraTarget && l.kind === "line");
      todos.push({ id: "revelacion", t: primera ? primera.start - 0.15 : ctx.ts + 0.5 });
    }
    for (const r of reacciones(ctx)) if (REACCIONES_FUERTES.has(r.expresion)) todos.push({ id: "impacto", t: r.t0 });
    for (const g of [...golpesEscena(ctx), ...golpesLinea(ctx)]) todos.push({ id: "bofetada", t: g.t });
    for (const t of empujonesLinea(ctx)) todos.push({ id: "empujon", t });
    for (const ev of ctx.eventos) {
      if (ev.accion === "faint") todos.push({ id: "caida", t: ev.t0 + 0.8 });
      if (ev.accion === "appear") todos.push({ id: "aparicion", t: ev.t0 });
    }
    for (const l of ctx.lineas) {
      const objeto = l.line !== null ? escena.lines[l.line]?.prop : null;
      const id = objeto ? SONIDO_OBJETO[objeto.item] : undefined;
      if (id) todos.push({ id, t: l.start + 0.15 });
    }
  });
  if (!datos.esFinal) todos.push({ id: "continuara", t: tiempos.finalStartFrame / tiempos.fps });

  const choca = (a: Sonido, b: Sonido) =>
    b.t - a.t < SEPARACION ||
    (GOLPES.has(a.id) && GOLPES.has(b.id) && b.t - a.t < HUECO_GOLPES) ||
    (a.id === b.id && DE_OBJETO.has(a.id) && b.t - a.t < HUECO_REPETIDO);
  const prioridad = (x: Sonido) => PRIORIDAD[x.id] ?? 0;
  let res: Sonido[] = [];
  for (const s of todos.filter((x) => disponibles.has(x.id) && x.t >= 0).sort((a, b) => a.t - b.t)) {
    // Si choca con otros, solo entra si es más importante que todos ellos (y los quita).
    const choques = res.filter((r) => choca(r, s));
    if (choques.every((r) => prioridad(s) > prioridad(r))) res = [...res.filter((r) => !choques.includes(r)), s];
  }
  return res;
};

export const Sonidos: React.FC<{ datos: DatosVideo }> = ({ datos }) => {
  const efectos = datos.efectos ?? {};
  const lista = useMemo(() => sonidosVideo(datos, new Set(Object.keys(efectos))), [datos, efectos]);
  const fps = datos.tiempos.fps;
  return (
    <>
      {lista.map((s, i) => (
        <Sequence key={i} from={Math.round(s.t * fps)} name={`Efecto: ${s.id}`}>
          <Html5Audio src={staticFile(efectos[s.id].archivo)} volume={efectos[s.id].volumen} />
        </Sequence>
      ))}
    </>
  );
};
