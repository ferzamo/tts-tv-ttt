// Planos dentro de una escena (montaje). Además del plano de conjunto (la cámara de la escena),
// cada línea puede ir en primer plano de un personaje (plano/contraplano en los diálogos) o en
// plano detalle del objeto que alguien saca. Lo decide la dirección (lines[].shot en
// historia.json); si no lo trae, unas reglas automáticas.
//
// Los cortes son secos y el encuadre de cada primer plano se fija al empezar: el personaje se
// mueve dentro del plano (un respingo de sorpresa se ve), no la cámara detrás de él.
import { centroCara, encuadrePrimerPlano, type Afin, type EstadoPersonaje, type Golpe } from "./animacion";
import { OBJETOS, objetoEn, type ContextoActuacion } from "./actuacion";
import type { LineaTiempo } from "./tipos";

/** `inicio`: desde cuándo se ve a esa persona en primer plano seguido (para que el acercamiento lento no salte). */
export type Plano =
  | { tipo: "close-up"; quien: string; t0: number; t1: number; encuadre: Afin; inicio: number }
  | { tipo: "detail"; quien: string; item: string; t0: number; t1: number; encuadre: Afin };

/** Plano de reacción con su encuadre (lo calcula Escena). */
export type ReaccionEncuadrada = { quien: string; t0: number; t1: number; encuadre: Afin };

/** Acercamiento lento de un primer plano, s segundos después de empezar (continuo entre planos seguidos). */
export const acercamientoLento = (s: number) => 1 + 0.01 * Math.min(Math.max(0, s), 5);

/** El corte llega un poco antes que la voz, como en la tele. */
const ANTICIPO = 0.1;
/** Planos más cortos que esto no se hacen: parecerían un salto. */
const MIN_PRIMER_PLANO = 0.9;
const MIN_DETALLE = 0.8;
/** El plano detalle entra cuando el objeto ya está en la mano y dura como mucho esto. */
const DETALLE_DESDE = 0.3;
const DETALLE_MAX = 2.6;

/** Acciones de línea que se ven en el plano de conjunto: dos personajes, o alguien que se mueve por la escena. */
export const ACCIONES_DE_CONJUNTO = new Set([
  "walk-to", "leave", "enter", "appear", "faint", "kneel", "push", "slap", "hug", "kiss", "step-back",
]);

/** Estado completo de un personaje en un instante (null si no está en la escena). */
export type EstadoEn = (id: string, t: number) => EstadoPersonaje | null;

/** ¿Se le puede hacer un primer plano en ese instante? De frente, a la vista y en su sitio. */
const enCuadro = (e: EstadoPersonaje | null) =>
  !!e && e.visible > 0.95 && !e.deEspaldas && e.silueta < 0.05 && Math.abs(e.dx) < 260 && e.dy < 120;

/** Personajes que se ven de frente y a tamaño normal (ni en primer plano de espaldas ni al fondo). */
const normales = (ctx: ContextoActuacion) => ctx.escena.characters.filter((c) => (ctx.pos[c.id]?.depth ?? "normal") === "normal");

type Decision = { tipo: "master" } | { tipo: "close-up"; quien: string } | { tipo: "detail"; quien: string | null };

/** Lo que pide el guion para una línea, o el montaje automático si no pide nada. */
const decidir = (ctx: ContextoActuacion, l: LineaTiempo, orden: number): Decision => {
  const guion = ctx.escena.lines[l.line!];
  const shot = guion?.shot;
  if (shot?.type === "master") return { tipo: "master" };
  if (shot?.type === "close-up") return shot.character ? { tipo: "close-up", quien: shot.character } : { tipo: "master" };
  if (shot?.type === "detail") return { tipo: "detail", quien: shot.character ?? null };

  // Automático: el objeto que se saca, en detalle; en los diálogos, primer plano de quien habla
  // (menos en la primera línea, que sitúa la escena, y si alguien va de espaldas en primer plano).
  if (guion?.prop && OBJETOS.has(guion.prop.item)) return { tipo: "detail", quien: guion.prop.character };
  const hayDelante = ctx.escena.characters.some((c) => ctx.pos[c.id]?.depth === "front");
  if (orden === 0 || hayDelante || normales(ctx).length < 2) return { tipo: "master" };
  if (!ctx.pos[l.speaker] || ctx.pos[l.speaker].depth !== "normal") return { tipo: "master" };
  // En dramatic-zoom el plano de la escena ya es el primer plano de su personaje.
  if (ctx.escena.camera === "dramatic-zoom" && ctx.escena.cameraTarget === l.speaker) return { tipo: "master" };
  return { tipo: "close-up", quien: l.speaker };
};

/** El objeto del plano detalle: el que se saca en la línea o, si no, el último que alguien tiene en la mano. */
const objetoDelDetalle = (ctx: ContextoActuacion, l: LineaTiempo, quien: string | null) => {
  const prop = ctx.escena.lines[l.line!]?.prop;
  if (prop && OBJETOS.has(prop.item) && (!quien || quien === prop.character)) return { quien: prop.character, item: prop.item };
  const candidatos = quien ? [quien] : ctx.escena.characters.map((c) => c.id);
  let mejor: { quien: string; item: string; desde: number } | null = null;
  for (const id of candidatos) {
    const o = objetoEn(ctx, id, l.start + 0.01);
    if (o && (!mejor || o.desde > mejor.desde)) mejor = { quien: id, item: o.item, desde: o.desde };
  }
  return mejor;
};

/**
 * Primeros planos y planos detalle de la escena, en orden y sin solaparse. Lo que no está en la
 * lista va en el plano de conjunto. `golpes`: alrededor de una bofetada siempre se ve a los dos.
 */
export const planosEscena = (
  ctx: ContextoActuacion,
  estadoEn: EstadoEn,
  golpes: Golpe[],
  reacciones: ReaccionEncuadrada[],
): Plano[] => {
  const { escena, te } = ctx;
  const habladas = ctx.lineas.filter((l) => l.kind === "line" && l.line !== null);
  // Si alguien sale de escena al final (exit-left/right), el final se ve en conjunto.
  const finUtil = escena.characters.some((c) => c.action === "exit-left" || c.action === "exit-right") ? te - 1.1 : te;
  const cara = (id: string, e: EstadoPersonaje) => centroCara(ctx.pos[id], e);
  const cercaDeGolpe = (a: number, b: number) => golpes.some((g) => g.t > a - 1.2 && g.t - 0.8 < b);
  const res: Plano[] = [];

  habladas.forEach((l, orden) => {
    const siguiente = ctx.lineas.find((x) => x.start > l.start + 0.01)?.start ?? te;
    const accion = escena.lines[l.line!]?.action;
    const d = decidir(ctx, l, orden);
    if (d.tipo === "master") return;

    if (d.tipo === "close-up") {
      if (!ctx.pos[d.quien] || ctx.pos[d.quien].depth !== "normal") return;
      if (accion && ACCIONES_DE_CONJUNTO.has(accion.action)) return;
      const t0 = l.start - ANTICIPO;
      const t1 = Math.min(finUtil, siguiente - ANTICIPO);
      if (t1 - t0 < MIN_PRIMER_PLANO || cercaDeGolpe(t0, t1)) return;
      const e0 = estadoEn(d.quien, t0 + 0.15);
      if (!enCuadro(e0) || !enCuadro(estadoEn(d.quien, t1 - 0.1))) return;
      // Si ya se le estaba viendo en primer plano (su línea anterior o su plano de reacción),
      // se sigue con el mismo encuadre: cortar a otro primer plano de la misma cara sería un salto.
      const anterior = res.at(-1);
      if (anterior?.tipo === "close-up" && anterior.quien === d.quien && t0 - anterior.t1 < 0.5) {
        res.push({ tipo: "close-up", quien: d.quien, t0, t1, encuadre: anterior.encuadre, inicio: anterior.inicio });
        return;
      }
      const r = reacciones.find((x) => x.quien === d.quien && x.t0 <= t0 && t0 <= x.t1 + 0.3);
      if (r) {
        res.push({ tipo: "close-up", quien: d.quien, t0, t1, encuadre: r.encuadre, inicio: r.t0 });
        return;
      }
      const encuadre = encuadrePrimerPlano(cara(d.quien, e0!), ctx.pos[d.quien].escala);
      res.push({ tipo: "close-up", quien: d.quien, t0, t1, encuadre, inicio: t0 });
      return;
    }

    const o = objetoDelDetalle(ctx, l, d.quien);
    if (!o || !ctx.pos[o.quien] || ctx.pos[o.quien].depth === "front") return;
    const t0 = l.start + DETALLE_DESDE;
    const t1 = Math.min(finUtil, siguiente - ANTICIPO, l.start + DETALLE_MAX, Math.max(l.end + 0.1, t0 + 1.2));
    if (t1 - t0 < MIN_DETALLE || cercaDeGolpe(t0, t1)) return;
    const e0 = estadoEn(o.quien, t0);
    if (!e0 || e0.visible < 0.95) return;
    // Detrás del objeto se ve, desenfocado, el pecho de quien lo sostiene.
    const esc = ctx.pos[o.quien].escala;
    const c = cara(o.quien, e0);
    const encuadre = encuadrePrimerPlano({ x: c.x, y: c.y + 150 * esc }, esc);
    res.push({ tipo: "detail", quien: o.quien, item: o.item, t0, t1, encuadre });
  });
  return res;
};

/** El plano en el instante t, o null si es el de conjunto. */
export const planoEn = (planos: Plano[], t: number) => planos.find((p) => t >= p.t0 && t < p.t1) ?? null;
