// Movimiento de los personajes además de la acción de escena (animacion.ts):
//
// 1. Acciones por línea: el guion dice qué hace un personaje cuando empieza a sonar una línea
//    (asentir, empujar, arrodillarse, irse…), con un objetivo opcional.
// 2. Actuación automática: postura según la expresión, reacción cuando la expresión cambia,
//    gestos al hablar, cabeceos de quien escucha y balanceo en reposo.
//
// Todo son funciones puras del tiempo: el mismo fotograma se dibuja siempre igual.
import { interpolate, random } from "remotion";
import catalogos from "./catalogos.json";
import { ANCHO, aperturaHabla, sujetar, suave, suaveIO, type Contexto, type EstadoPersonaje } from "./animacion";
import type { PersonajeEnEscena } from "./tipos";

export const ACCIONES_LINEA = new Set(catalogos.lineActions);
export const OBJETOS = new Set(catalogos.props);

export type EventoLinea = {
  quien: string;
  accion: string;
  /** Personaje al que va dirigida, o null si está solo en escena. */
  objetivo: string | null;
  /** Inicio y fin de la línea, en segundos globales. */
  t0: number;
  t1: number;
  /** Si quien actúa es quien dice la línea. */
  habla: boolean;
};

export type ContextoActuacion = Contexto & { eventos: EventoLinea[] };

const xBase = (ctx: Contexto, id: string) => ctx.pos[id]?.x ?? 540;

/** El otro personaje más cercano (por posición de partida). */
export const masCercano = (ctx: Contexto, id: string): string | null => {
  const x = xBase(ctx, id);
  let mejor: string | null = null;
  let dist = Infinity;
  for (const o of ctx.escena.characters) {
    if (o.id === id) continue;
    const d = Math.abs(xBase(ctx, o.id) - x);
    if (d < dist) {
      dist = d;
      mejor = o.id;
    }
  }
  return mejor;
};

/** Acciones de las líneas de la escena, con sus tiempos. Ignora lo que no se puede representar. */
export const eventosLinea = (ctx: Contexto): EventoLinea[] => {
  const ids = new Set(ctx.escena.characters.map((c) => c.id));
  const res: EventoLinea[] = [];
  for (const l of ctx.lineas) {
    if (l.kind !== "line" || l.line === null) continue;
    const a = ctx.escena.lines[l.line]?.action;
    if (!a || !ids.has(a.character) || !ACCIONES_LINEA.has(a.action)) continue;
    const objetivo = a.target && a.target !== a.character && ids.has(a.target) ? a.target : masCercano(ctx, a.character);
    res.push({ quien: a.character, accion: a.action, objetivo, t0: l.start, t1: l.end, habla: l.speaker === a.character });
  }
  return res;
};

/** Momento en que empieza la acción: irse o dar la espalda, si lo dice quien actúa, al acabar de decirlo. */
const inicio = (ev: EventoLinea) =>
  ev.habla && (ev.accion === "leave" || ev.accion === "turn-away") ? ev.t1 - 0.15 : ev.accion === "slap" ? ev.t0 + 0.35 : ev.t0;

/** Separación mínima entre dos personajes que se acercan (no se atraviesan). */
const separacion = (ctx: Contexto, id: string) => 260 * (ctx.pos[id]?.escala ?? 1.3);

/**
 * Desplazamiento horizontal que se queda: acercarse a alguien, retroceder o salir empujado.
 * No depende de abrazos ni besos, que se calculan encima de esto.
 */
export const desplazamiento = (ctx: ContextoActuacion, id: string, t: number) => {
  let d = 0;
  const x = xBase(ctx, id);
  for (const ev of ctx.eventos) {
    const k = t - inicio(ev);
    if (k < 0) continue;
    if (ev.quien === id && ev.accion === "walk-to" && ev.objetivo) {
      const dist = xBase(ctx, ev.objetivo) - x;
      const falta = dist - Math.sign(dist) * separacion(ctx, id);
      if (Math.sign(falta) === Math.sign(dist)) d += falta * suaveIO(k / 0.9);
    }
    if (ev.quien === id && ev.accion === "step-back") {
      const dir = ev.objetivo ? Math.sign(xBase(ctx, ev.objetivo) - x) || 1 : x < 540 ? 1 : -1;
      d -= dir * 90 * suave(k / 0.5);
    }
    if (ev.objetivo === id && ev.accion === "push" && k >= 0.3) {
      const dir = Math.sign(x - xBase(ctx, ev.quien)) || 1;
      d += dir * 120 * suave((k - 0.3) / 0.35);
    }
  }
  return d;
};

/** Cuánto tienen que acercarse entre los dos para que las caras se toquen (con el signo del hueco). */
const acercamientoBeso = (ctx: ContextoActuacion, id: string, hueco: number) => {
  const cara = 230 * (ctx.pos[id]?.escala ?? 1.3);
  const falta = Math.abs(hueco) - cara;
  return falta > 0 ? Math.sign(hueco) * falta : 0;
};

const xActual = (ctx: ContextoActuacion, id: string, t: number) => xBase(ctx, id) + desplazamiento(ctx, id, t);

/** Hacia dónde queda el objetivo (-1 izquierda, 1 derecha). */
const hacia = (ctx: ContextoActuacion, de: string, a: string | null, t: number) => {
  if (!a) return xBase(ctx, de) < 540 ? 1 : -1;
  return Math.sign(xActual(ctx, a, t) - xActual(ctx, de, t)) || 1;
};

/** Pasos al andar: un pequeño bote. */
const pasos = (k: number, dur: number) => (k >= 0 && k <= dur ? Math.abs(Math.sin(k * Math.PI * 4.4)) * 12 : 0);

/** Instantes en que alguien recibe una bofetada por una línea (destello y sacudida de cámara). */
export const golpesLinea = (ctx: ContextoActuacion) =>
  ctx.eventos.filter((ev) => ev.accion === "slap" && ev.objetivo).map((ev) => inicio(ev) + 0.1);

/** Siguiente línea que dice un personaje después de un instante (para volver a darse la vuelta). */
const siguienteLinea = (ctx: Contexto, id: string, despues: number) =>
  ctx.lineas.find((l) => l.speaker === id && l.kind === "line" && l.start > despues)?.start ?? Infinity;

/** Aplica a `e` las acciones de línea en las que participa el personaje (como actor o como objetivo). */
export const accionesLinea = (ctx: ContextoActuacion, c: PersonajeEnEscena, t: number, e: EstadoPersonaje) => {
  const id = c.id;
  e.dx += desplazamiento(ctx, id, t);

  for (const ev of ctx.eventos) {
    const t0 = inicio(ev);
    const k = t - t0;
    if (k < 0) continue;
    const dur = Math.max(0.6, ev.t1 - ev.t0);

    if (ev.quien === id) {
      const dir = hacia(ctx, id, ev.objetivo, t);
      switch (ev.accion) {
        case "nod": {
          if (k < 0.9) {
            const b = Math.abs(Math.sin((k * Math.PI) / 0.45));
            e.dy += 10 * b;
            e.estirar *= 1 - 0.02 * b;
          }
          break;
        }
        case "shake-head": {
          if (k < 1.2) {
            const s = Math.sin(k * Math.PI * 2 * 2.2);
            e.mirada = s;
            e.rot += 1.8 * s * (1 - k / 1.2);
          }
          break;
        }
        case "laugh": {
          const L = Math.min(dur, 2.4);
          if (k < L) {
            const env = sujetar(k / 0.2) * sujetar((L - k) / 0.3);
            const b = Math.abs(Math.sin(k * Math.PI * 5.5));
            e.dy -= 13 * b * env;
            e.estirar *= 1 + 0.014 * b * env;
            e.rot -= dir * 1.8 * env;
          }
          break;
        }
        case "sob": {
          const L = dur + 0.5;
          if (k < L) {
            const env = sujetar(k / 0.3) * sujetar((L - k) / 0.4);
            e.dy += (12 + 6 * Math.abs(Math.sin(k * Math.PI * 6))) * env;
            e.estirar *= 1 - 0.022 * env;
            e.rot += dir * 2.5 * env;
            e.expresion = "crying";
          }
          break;
        }
        case "tremble": {
          if (k < 1.1) e.dx += Math.sin(k * Math.PI * 2 * 7) * 18 * (1 - k / 1.1);
          break;
        }
        case "lean-in": {
          const env = suave(k / 0.4) * (1 - suave((k - dur - 0.2) / 0.5));
          e.rot += dir * 5 * env;
          e.dx += dir * 35 * env;
          break;
        }
        case "step-back": {
          e.dy -= pasos(k, 0.5) * 0.6;
          e.escala *= 1 - 0.04 * suave(k / 0.5);
          break;
        }
        case "walk-to": {
          e.dy -= pasos(k, 0.9);
          e.rot += dir * 2 * Math.sin(k * Math.PI * 4.4) * (k < 0.9 ? 1 : 0);
          e.encima = true;
          if (k < 0.9) e.mirada = dir;
          break;
        }
        case "leave": {
          const x = xActual(ctx, id, t0);
          const lado = x < 540 ? -1 : x > 540 ? 1 : -hacia(ctx, id, ev.objetivo, t0);
          const recorrido = lado < 0 ? x + 450 : ANCHO - x + 450;
          const p = suaveIO((k - 0.15) / 1.2);
          e.dx += lado * recorrido * p;
          if (p > 0 && p < 1) e.dy -= pasos(k, 1.4);
          e.encima = true;
          break;
        }
        case "turn-away": {
          const fin = siguienteLinea(ctx, id, ev.t1) - 0.3;
          const entra = (t - t0) / 0.35;
          const sale = (t - fin) / 0.35;
          if (entra >= 0 && sale < 1) {
            if (sale >= 0) {
              e.aplastar *= Math.max(0.05, Math.abs(Math.cos(sale * Math.PI)));
              e.deEspaldas = sale < 0.5;
            } else {
              e.aplastar *= entra < 1 ? Math.max(0.05, Math.abs(Math.cos(entra * Math.PI))) : 1;
              e.deEspaldas = entra >= 0.5;
            }
            const giro = suave(entra) * (1 - suave(sale));
            e.dx -= dir * 45 * giro;
          }
          break;
        }
        case "kneel": {
          // Se levanta si después hace otra cosa o le abrazan o le besan.
          const fin = ctx.eventos.find(
            (o) => o !== ev && inicio(o) > t0 && (o.quien === id || (o.objetivo === id && (o.accion === "hug" || o.accion === "kiss"))),
          );
          const p = suave(k / 0.5) * (fin ? 1 - suave((t - inicio(fin)) / 0.5) : 1);
          e.dy += 190 * p;
          e.rot += dir * 3 * p;
          break;
        }
        case "faint": {
          if (k < 0.4) e.rot += Math.sin(k * Math.PI * 5) * 4;
          const p = suave((k - 0.35) / 0.6);
          e.rot -= dir * 32 * p;
          e.dy += 560 * p;
          if (k > 0.25) e.ojos = 0;
          break;
        }
        case "push": {
          if (k < 0.15) e.dx += dir * 120 * (k / 0.15);
          else if (k < 0.6) e.dx += dir * 120 * (1 - suave((k - 0.15) / 0.45));
          if (k < 0.6) e.rot += dir * 7 * Math.sin((k / 0.6) * Math.PI);
          e.encima = true;
          break;
        }
        case "slap": {
          if (!ev.objetivo) break;
          if (k < 0.12) e.dx += dir * 110 * (k / 0.12);
          else if (k < 0.5) e.dx += dir * 110 * (1 - suave((k - 0.12) / 0.38));
          if (k < 0.5) e.rot += dir * 6 * Math.sin((k / 0.5) * Math.PI);
          e.encima = true;
          break;
        }
        case "hug":
        case "kiss": {
          if (!ev.objetivo) break;
          const suelta = ev.t1 + (ev.accion === "hug" ? 1.0 : 0.8);
          const p = suave(k / 0.9) * (1 - suave((t - suelta) / 0.6));
          const hueco = xActual(ctx, ev.objetivo, t) - xActual(ctx, id, t);
          if (ev.accion === "hug") e.dx += hueco * 0.42 * p;
          else e.dx += acercamientoBeso(ctx, id, hueco) * 0.8 * p;
          e.rot += Math.sign(hueco) * (ev.accion === "hug" ? 7 : 2.5) * p;
          e.encima = true;
          if (ev.accion === "kiss" && p > 0.6) {
            e.ojos = 0;
            e.expresion = "in-love";
          }
          break;
        }
      }
    }

    // Quien recibe.
    if (ev.objetivo === id) {
      const de = Math.sign(xActual(ctx, id, t) - xActual(ctx, ev.quien, t)) || 1;
      if (ev.accion === "push") {
        const kk = k - 0.3;
        if (kk >= 0 && kk < 0.7) e.rot += de * 9 * (1 - kk / 0.7);
        if (kk >= 0 && kk < 0.4) e.dy -= Math.sin((kk / 0.4) * Math.PI) * 10;
      }
      if (ev.accion === "slap") {
        const kk = k - 0.1;
        if (kk >= 0) {
          if (kk < 0.6) {
            e.dx += de * 40 * Math.sin((Math.min(1, kk / 0.15) * Math.PI) / 2) * (1 - kk / 0.6);
            e.rot += de * 9 * (1 - kk / 0.6);
          }
          e.bofetada = Math.max(e.bofetada, interpolate(kk, [0, 0.1, 2.5], [0, 1, 0.55], { extrapolateRight: "clamp" }));
        }
      }
      if (ev.accion === "kiss") {
        const suelta = ev.t1 + 0.8;
        const p = suave(k / 0.9) * (1 - suave((t - suelta) / 0.6));
        e.dx += acercamientoBeso(ctx, ev.quien, xActual(ctx, ev.quien, t) - xActual(ctx, id, t)) * 0.2 * p;
        e.rot -= de * 2.5 * p;
        if (p > 0.6) {
          e.ojos = 0;
          e.expresion = "in-love";
        }
      }
    }
  }
};

// ───────────────────────── Actuación automática ─────────────────────────

type Postura = { dy: number; rot: number; escala: number };

/** Postura de cada expresión. rot > 0 es inclinarse hacia el otro personaje. */
const POSTURAS: Record<string, Postura> = {
  neutral: { dy: 0, rot: 0, escala: 1 },
  happy: { dy: -5, rot: 0.5, escala: 1.005 },
  sad: { dy: 14, rot: 1.5, escala: 0.985 },
  crying: { dy: 20, rot: 2.5, escala: 0.98 },
  angry: { dy: -6, rot: 3.5, escala: 1.02 },
  surprised: { dy: -10, rot: -3, escala: 1.01 },
  "in-love": { dy: -4, rot: 2.5, escala: 1 },
  smug: { dy: -7, rot: -2.5, escala: 1.01 },
};
const postura = (e: string) => POSTURAS[e] ?? POSTURAS.neutral;

/** Energía de los gestos al hablar según la expresión. */
const ENERGIA: Record<string, number> = { angry: 1.8, surprised: 1.4, happy: 1.3, crying: 1.2 };

export type CambioExpresion = { t: number; expresion: string };

/** Expresiones de un personaje a lo largo de la escena: la inicial y la de cada línea suya que la cambia. */
export const cambiosExpresion = (ctx: Contexto, c: PersonajeEnEscena): CambioExpresion[] => {
  const res: CambioExpresion[] = [{ t: -Infinity, expresion: c.expression }];
  for (const l of ctx.lineas) {
    if (l.speaker === c.id && l.expression && l.expression !== res[res.length - 1].expresion) {
      res.push({ t: l.start - 0.1, expresion: l.expression });
    }
  }
  return res;
};

export const expresionEn = (cambios: CambioExpresion[], t: number) => {
  let e = cambios[0].expresion;
  for (const x of cambios) if (x.t <= t) e = x.expresion;
  return e;
};

/** Reacción breve al cambiar de expresión (0-1-0 en 0,6 s). */
const pulso = (k: number) => (k >= 0 && k < 0.6 ? Math.sin((k / 0.6) * Math.PI) * (1 - k / 1.2) : 0);

export const actuacionAutomatica = (
  ctx: ContextoActuacion,
  c: PersonajeEnEscena,
  t: number,
  e: EstadoPersonaje,
  cambios: CambioExpresion[],
) => {
  const id = c.id;
  // A quién se dirige: quien habla ahora (si no es él) o el más cercano.
  const hablando = ctx.lineas.find((l) => l.kind === "line" && t >= l.start && t <= l.end && l.speaker !== "narrator");
  const otro = hablando && hablando.speaker !== id && ctx.pos[hablando.speaker] ? hablando.speaker : masCercano(ctx, id);
  const dir = otro ? hacia(ctx, id, otro, t) : 0;

  // Balanceo en reposo: cambia el peso de un pie a otro.
  const f1 = random(`${id}-peso`) * Math.PI * 2;
  const f2 = random(`${id}-vaiven`) * Math.PI * 2;
  e.rot += 0.9 * Math.sin(t * 0.8 + f1);
  e.dx += 6 * Math.sin(t * 0.43 + f2);

  // Postura según la expresión, con transición suave entre la anterior y la actual.
  let i = 0;
  for (let j = 0; j < cambios.length; j++) if (cambios[j].t <= t) i = j;
  const actual = postura(cambios[i].expresion);
  const previa = postura(cambios[Math.max(0, i - 1)].expresion);
  const w = i === 0 ? 1 : suave((t - cambios[i].t) / 0.45);
  const mezcla = (a: number, b: number) => a + (b - a) * w;
  e.dy += mezcla(previa.dy, actual.dy);
  e.rot += mezcla(previa.rot, actual.rot) * dir;
  e.escala *= mezcla(previa.escala, actual.escala);

  // Reacción al cambiar de expresión.
  if (i > 0) {
    const p = pulso(t - cambios[i].t);
    switch (cambios[i].expresion) {
      case "surprised":
        e.dy -= 34 * p;
        e.escala *= 1 + 0.03 * p;
        e.dx -= dir * 22 * p;
        break;
      case "angry":
        e.dx += dir * 30 * p;
        e.rot += dir * 3 * p;
        break;
      case "happy":
        e.dy -= 24 * p;
        break;
      case "in-love":
        e.escala *= 1 + 0.025 * p;
        break;
      case "sad":
      case "crying":
        e.dy += 16 * p;
        break;
      case "smug":
        e.rot -= dir * 3 * p;
        break;
    }
  }

  // Al hablar: gesticula al ritmo de las sílabas, inclinado hacia quien escucha,
  // con un pequeño impulso al empezar cada frase.
  const suyas = ctx.lineas.filter((l) => l.speaker === id && l.kind === "line");
  const propia = suyas.find((l) => t >= l.start && t <= l.end);
  if (propia) {
    const env = sujetar((t - propia.start) / 0.25) * sujetar((propia.end - t) / 0.25);
    const energia = ENERGIA[expresionEn(cambios, t)] ?? 1;
    const h = aperturaHabla(t, [propia]);
    e.dy -= 7 * h * env * energia;
    e.rot += dir * 1.5 * env * energia;
    e.escala *= 1 + 0.012 * env;
    const kk = t - propia.start;
    if (kk < 0.5) e.dx += dir * 12 * energia * Math.sin((kk / 0.5) * Math.PI);
  }

  // Al escuchar: se gira un poco hacia quien habla y a veces asiente.
  if (hablando && hablando.speaker !== id && otro === hablando.speaker) {
    const env = sujetar((t - hablando.start) / 0.3) * sujetar((hablando.end - t) / 0.3);
    e.rot += dir * 1.2 * env;
  }
  const expr = expresionEn(cambios, t);
  if (expr === "neutral" || expr === "happy" || expr === "sad" || expr === "in-love") {
    for (const l of ctx.lineas) {
      if (l.kind !== "line" || l.speaker === id || l.speaker === "narrator") continue;
      if (random(`${id}-asiente-${l.start}`) > 0.45) continue;
      const tn = l.start + (l.end - l.start) * (0.35 + 0.3 * random(`${id}-cuando-${l.start}`));
      const kk = t - tn;
      if (kk >= 0 && kk < 0.6) e.dy += 6 * Math.abs(Math.sin((kk / 0.3) * Math.PI));
    }
  }
};

// ───────────────────────── Objetos ─────────────────────────

export type ObjetoEnMano = { item: string; desde: number };

/** El último objeto que ha sacado un personaje hasta el instante t (lo sostiene hasta el final de la escena). */
export const objetoEn = (ctx: Contexto, id: string, t: number): ObjetoEnMano | null => {
  let res: ObjetoEnMano | null = null;
  for (const l of ctx.lineas) {
    if (l.kind !== "line" || l.line === null || l.start > t) continue;
    const o = ctx.escena.lines[l.line]?.prop;
    if (o && o.character === id && OBJETOS.has(o.item)) res = { item: o.item, desde: l.start };
  }
  return res;
};
