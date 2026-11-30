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
import {
  ANCHO,
  CAMARA_LENTA,
  aperturaHabla,
  curvaBofetada,
  curvaGolpeRecibido,
  sujetar,
  suave,
  suaveIO,
  type Contexto,
  type EstadoPersonaje,
  type Golpe,
} from "./animacion";
import type { LineaTiempo, PersonajeEnEscena } from "./tipos";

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

/** Bofetadas de las líneas: instante del impacto, quién la da y quién la recibe. */
export const golpesLinea = (ctx: ContextoActuacion): Golpe[] =>
  ctx.eventos
    .filter((ev) => ev.accion === "slap" && ev.objetivo)
    .map((ev) => ({ t: inicio(ev) + 0.1, quien: ev.quien, objetivo: ev.objetivo! }));

/** Empujones de las líneas (para la tensión): instante en que llega el empujón. */
export const empujonesLinea = (ctx: ContextoActuacion) =>
  ctx.eventos.filter((ev) => ev.accion === "push" && ev.objetivo).map((ev) => inicio(ev) + 0.3);

/** Entrada a mitad de escena de un personaje (enter o appear), si la tiene. */
export const entradaDe = (ctx: ContextoActuacion, id: string) =>
  ctx.eventos.find((ev) => ev.quien === id && (ev.accion === "enter" || ev.accion === "appear")) ?? null;

/** Lado por el que entra quien hace "enter": el de su posición (center, por la derecha). */
const ladoEntrada = (ctx: Contexto, id: string) => (xBase(ctx, id) < 540 ? -1 : 1);

/** Antes de entrar no se ve; al entrar camina desde fuera o aparece a contraluz. */
const aplicarEntrada = (ctx: ContextoActuacion, id: string, t: number, e: EstadoPersonaje) => {
  const ev = entradaDe(ctx, id);
  if (!ev) return;
  const k = t - ev.t0;
  if (ev.accion === "enter") {
    const lado = ladoEntrada(ctx, id);
    const x = xBase(ctx, id);
    const fuera = lado < 0 ? x + 450 : ANCHO - x + 450;
    e.dx += lado * fuera * (1 - suaveIO(k / 1.0));
    e.dy -= pasos(k, 1.0);
    if (k < 1.0) e.mirada = -lado;
    if (k < 0) e.visible = 0;
    e.encima = e.encima || (k >= 0 && k < 1.0);
    return;
  }
  // appear: se abre una puerta de luz, se ve la silueta a contraluz y luego se ilumina.
  if (k < 0) {
    e.visible = 0;
    return;
  }
  e.puerta = suave(k / 0.35) * (1 - suave((k - 1.5) / 0.6));
  e.visible = suave((k - 0.12) / 0.3);
  e.silueta = 1 - suave((k - 1.5) / 0.5);
  e.escala *= 0.95 + 0.05 * suave(k / 0.7);
};

/** Siguiente línea que dice un personaje después de un instante (para volver a darse la vuelta). */
const siguienteLinea = (ctx: Contexto, id: string, despues: number) =>
  ctx.lineas.find((l) => l.speaker === id && l.kind === "line" && l.start > despues)?.start ?? Infinity;

/** Aplica a `e` las acciones de línea en las que participa el personaje (como actor o como objetivo). */
export const accionesLinea = (ctx: ContextoActuacion, c: PersonajeEnEscena, t: number, e: EstadoPersonaje) => {
  const id = c.id;
  e.dx += desplazamiento(ctx, id, t);
  aplicarEntrada(ctx, id, t, e);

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
          // De rodillas mira hacia arriba, a quien tiene delante.
          if (p > 0.05) e.miradaY = -0.8 * p;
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
          const f = curvaBofetada(k);
          e.dx += dir * 110 * f;
          e.rot += dir * 6 * f;
          e.encima = true;
          break;
        }
        case "point":
        case "cover-face":
        case "hand-on-heart":
        case "hand-to-mouth":
        case "hands-on-hips": {
          // Gestos con los brazos (solo se ven en los personajes con brazos articulados): el
          // brazo sube, se queda mientras dura la línea (al menos 1,4 s) y baja.
          const L = Math.min(Math.max(1.4, dur + 0.3), 4);
          const p = sujetar(k / 0.35) * (1 - sujetar((k - L) / 0.45));
          if (p > 0) e.gesto = { tipo: ev.accion, p, dir };
          // Al señalar se echa hacia quien acusa.
          if (ev.accion === "point") e.rot += dir * 2.5 * p;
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
          const f = curvaGolpeRecibido(kk);
          e.dx += de * 45 * f;
          e.rot += de * 10 * f;
          // Aprieta los ojos durante el impacto a cámara lenta.
          if (kk < CAMARA_LENTA) e.ojos = 0.15;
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

// ───────────────────────── Planos de reacción ─────────────────────────

export type Reaccion = {
  quien: string;
  expresion: string;
  /** Corte a su cara (y cambio de expresión) y vuelta al plano de la escena. */
  t0: number;
  t1: number;
};

/**
 * Reacciones de quien escucha: al final de la línea, y el plano se mantiene hasta un poco
 * después de que empiece la siguiente (o al menos 1,2 s), sin pasarse del final de la escena.
 */
export const reacciones = (ctx: Contexto): Reaccion[] => {
  const ids = new Set(ctx.escena.characters.map((c) => c.id));
  const lineas = ctx.lineas.filter((l) => l.kind === "line" && l.line !== null);
  const res: Reaccion[] = [];
  lineas.forEach((l, i) => {
    const r = ctx.escena.lines[l.line!]?.reaction;
    if (!r || !ids.has(r.character) || r.character === l.speaker) return;
    const t0 = Math.max(l.start + 0.5, l.end - 0.55);
    const siguiente = lineas[i + 1]?.start ?? ctx.te;
    const t1 = Math.min(ctx.te - 0.15, Math.max(t0 + 1.2, siguiente + 0.35));
    if (t1 > t0 + 0.3) res.push({ quien: r.character, expresion: r.expression, t0, t1 });
  });
  return res;
};

/**
 * Expresiones de un personaje a lo largo de la escena: la inicial, la de cada línea suya que la
 * cambia y la de cada plano de reacción suyo.
 */
export const cambiosExpresion = (ctx: Contexto, c: PersonajeEnEscena): CambioExpresion[] => {
  const marcas: CambioExpresion[] = [];
  for (const l of ctx.lineas) {
    if (l.speaker === c.id && l.expression) marcas.push({ t: l.start - 0.1, expresion: l.expression });
  }
  for (const r of reacciones(ctx)) if (r.quien === c.id) marcas.push({ t: r.t0, expresion: r.expresion });
  marcas.sort((a, b) => a.t - b.t);
  const res: CambioExpresion[] = [{ t: -Infinity, expresion: c.expression }];
  for (const m of marcas) if (m.expresion !== res[res.length - 1].expresion) res.push(m);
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
        e.ojo *= 1 + 0.3 * p;
        e.cejas += 6 * p;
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
    // Con brazos articulados, en algunas frases la mano acompaña lo que dice: sube al empezar
    // y se mueve con el ritmo de la frase.
    if (random(`${id}-gesticula-${propia.start}`) < 0.6) {
      const mano = sujetar((t - propia.start) / 0.45) * sujetar((propia.end + 0.2 - t) / 0.45);
      const ritmo = 0.5 + 0.5 * Math.sin(kk * 2.4 + random(`${id}-ritmo-${propia.start}`) * 6);
      e.manos = Math.max(e.manos, mano * Math.min(1, (0.5 + 0.3 * ritmo) * energia));
    }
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

  rostro(ctx, id, t, e, expr, propia ?? null, hablando ?? null);
};

const SIN_LETRAS = /[^\p{L}]/gu;

/**
 * Ojos y cejas: mirada vertical (abajo si está triste, miradas fugaces cuando no habla),
 * cejas que suben en las palabras con énfasis (o se fruncen si está enfadado) y párpados
 * a media asta según con qué cara escucha.
 */
const rostro = (
  ctx: ContextoActuacion,
  id: string,
  t: number,
  e: EstadoPersonaje,
  expr: string,
  propia: LineaTiempo | null,
  hablando: LineaTiempo | null,
) => {
  let my = expr === "sad" || expr === "crying" ? 0.55 : expr === "smug" ? 0.2 : 0;
  if (!propia) {
    // Cada pocos segundos, a veces baja o aparta la vista un momento.
    const periodo = 3.2 + random(`${id}-periodo`) * 2.2;
    const tt = t + random(`${id}-fase`) * periodo;
    const n = Math.floor(tt / periodo);
    const kk = tt - n * periodo;
    if (kk < 0.75 && random(`${id}-mira-${n}`) < 0.5) {
      const env = sujetar(kk / 0.1) * sujetar((0.75 - kk) / 0.12);
      my += (random(`${id}-abajo-${n}`) < 0.65 ? 0.8 : -0.6) * env;
    }
  }
  if (e.miradaY === null) e.miradaY = Math.max(-1, Math.min(1, my));

  if (propia) {
    let enfasis = 0;
    for (const w of propia.words) {
      const pregunta = /[?¿]/.test(w.text);
      const fuerte = pregunta || /[!¡]/.test(w.text) || (w.text.replace(SIN_LETRAS, "").length >= 7 && random(`${id}-enf-${w.start}`) < 0.4);
      if (!fuerte) continue;
      const dur = Math.max(0.15, w.end - w.start);
      const kk = t - w.start;
      if (kk < -0.05 || kk > dur + 0.3) continue;
      const env = sujetar((kk + 0.05) / 0.1) * sujetar((dur + 0.3 - kk) / 0.3);
      enfasis = Math.max(enfasis, env * (pregunta ? 1.3 : 1));
    }
    e.cejas += (expr === "angry" ? -5 : 7) * enfasis;
    if (expr === "smug") e.parpado += 0.1;
  } else if (hablando && hablando.speaker !== id) {
    if (expr === "angry") e.parpado += 0.15;
    if (expr === "sad" || expr === "crying") e.parpado += 0.12;
    if (expr === "smug") e.parpado += 0.08;
  }
};

// ───────────────────────── Tensión ─────────────────────────

const ETIQUETA_GRITO = /\[(shouting|shouts|yelling|yells|screaming|screams|furious)\]/i;

/** ¿Es un grito? Con etiqueta de grito, o una exclamación corta que ocupa toda la línea. */
export const esGrito = (texto: string) => {
  if (ETIQUETA_GRITO.test(texto)) return true;
  const limpio = texto.replace(/\[[^\]]*\]/g, "").trim();
  const palabras = limpio.split(/\s+/).filter(Boolean).length;
  return /^¡[^¡!]+!$/.test(limpio) && palabras <= 8;
};

const EXPRESIONES_TENSAS = new Set(["angry", "crying", "surprised"]);

/** Línea dramática de un personaje: la cámara se le acerca despacio mientras la dice. */
export const lineaTensa = (ctx: Contexto, l: LineaTiempo, cambios: Record<string, CambioExpresion[]>) => {
  if (l.kind !== "line" || l.line === null || !cambios[l.speaker]) return false;
  const texto = ctx.escena.lines[l.line]?.text ?? l.text;
  return esGrito(texto) || EXPRESIONES_TENSAS.has(expresionEn(cambios[l.speaker], l.start + 0.05));
};

/** Gritos de la escena (línea del personaje en pantalla). */
export const gritos = (ctx: Contexto) =>
  ctx.lineas.filter(
    (l) => l.kind === "line" && l.line !== null && l.speaker !== "narrator" && ctx.pos[l.speaker] && esGrito(ctx.escena.lines[l.line]?.text ?? ""),
  );

/** Tensión de la escena en el instante t (0-1): golpes, empujones, enfados y gritos. Tiñe de rojo la viñeta. */
export const nivelTension = (
  ctx: ContextoActuacion,
  cambios: Record<string, CambioExpresion[]>,
  golpes: Golpe[],
  t: number,
) => {
  let n = 0;
  for (const g of golpes) {
    const k = t - g.t;
    if (k >= 0) n = Math.max(n, 0.9 * (1 - suave((k - 0.4) / 2)));
  }
  for (const tp of empujonesLinea(ctx)) {
    const k = t - tp;
    if (k >= 0) n = Math.max(n, 0.6 * (1 - suave((k - 0.2) / 1.5)));
  }
  for (const lista of Object.values(cambios)) {
    let i = 0;
    for (let j = 0; j < lista.length; j++) if (lista[j].t <= t) i = j;
    const ahora = lista[i].expresion === "angry";
    const antes = i > 0 && lista[i - 1].expresion === "angry";
    const w = i === 0 ? 1 : suave((t - lista[i].t) / 0.6);
    n = Math.max(n, 0.45 * (ahora ? (antes ? 1 : w) : antes ? 1 - w : 0));
  }
  for (const l of gritos(ctx)) {
    const env = sujetar((t - l.start) / 0.2) * sujetar((l.end + 0.4 - t) / 0.4);
    n = Math.max(n, 0.6 * env);
  }
  return n;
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
