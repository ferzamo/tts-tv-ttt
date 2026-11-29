import { Easing, interpolate, random } from "remotion";
import catalogos from "./catalogos.json";
import type { Escena, LineaTiempo, PersonajeEnEscena } from "./tipos";

export const ANCHO = 1080;
export const ALTO = 1920;
export const FONDO_ANCHO = 1440;
/** Desplazamiento horizontal del fondo centrado (1440 en un encuadre de 1080). */
export const FONDO_CENTRO_X = -(FONDO_ANCHO - ANCHO) / 2;
/** Los personajes llegan un poco por debajo del borde inferior. */
export const BASE_Y = 1965;
/** Centro de la cara en el viewBox del personaje. */
export const CARA = { x: 300, y: 260 };

export const sujetar = (v: number) => Math.max(0, Math.min(1, v));
export const suave = (v: number) => Easing.bezier(0.33, 0, 0.2, 1)(sujetar(v));
export const suaveIO = (v: number) => Easing.inOut(Easing.cubic)(sujetar(v));

export const ACCIONES = new Set(catalogos.actions);
export const CAMARAS = new Set(catalogos.cameras);

/** Posición X (centro) y escala de cada personaje según cuántos hay en la escena. */
export const colocar = (escena: Escena) => {
  const n = escena.characters.length;
  const escala = n <= 1 ? 1.48 : n === 2 ? 1.34 : 1.12;
  const tabla: Record<string, number> =
    n <= 1
      ? { left: 420, center: 540, right: 660 }
      : n === 2
        ? { left: 300, center: 540, right: 780 }
        : { left: 225, center: 540, right: 855 };
  // Con 2 o 3 personajes se reparten siempre por todo el ancho, respetando su orden
  // de izquierda a derecha (dos en "center" y "right" se solaparían).
  const orden = ["left", "center", "right"];
  const huecos = n === 2 ? [tabla.left, tabla.right] : [tabla.left, tabla.center, tabla.right];
  const ordenados = [...escena.characters].sort((a, b) => orden.indexOf(a.position) - orden.indexOf(b.position));
  const res: Record<string, { x: number; escala: number; caraY: number }> = {};
  for (const c of escena.characters) {
    const x = n <= 1 ? (tabla[c.position] ?? 540) : huecos[ordenados.indexOf(c)];
    const top = BASE_Y - 800 * escala;
    res[c.id] = { x, escala, caraY: top + CARA.y * escala };
  }
  return res;
};

// ───────────────────────── Boca ─────────────────────────

const silabas = (palabra: string) =>
  Math.max(1, (palabra.toLowerCase().match(/[aeiouáéíóúü]+/g) ?? []).length);

/** Apertura de la boca (0-1) de quien está hablando en el instante t. */
export const aperturaHabla = (t: number, lineas: LineaTiempo[]) => {
  for (const l of lineas) {
    if (t < l.start || t > l.end) continue;
    for (const w of l.words) {
      if (t >= w.start && t <= w.end) {
        const dur = Math.max(0.05, w.end - w.start);
        const f = ((t - w.start) / dur) * silabas(w.text);
        const frac = f - Math.floor(f);
        return 0.2 + 0.8 * Math.sin(Math.PI * frac);
      }
    }
    return 0.06;
  }
  return 0;
};

// ───────────────────────── Ojos ─────────────────────────

/** Apertura de los ojos con parpadeos pseudoaleatorios pero deterministas. */
export const apertura = (t: number, semilla: string) => {
  let tb = 0.8 + random(`${semilla}-0`) * 2;
  for (let k = 1; tb <= t + 0.2 && k < 500; k++) {
    const d = t - tb;
    if (d >= 0 && d <= 0.18) return 1 - Math.sin((Math.PI * d) / 0.18) * 0.95;
    tb += 2.6 + random(`${semilla}-${k}`) * 2.6;
  }
  return 1;
};

// ───────────────────────── Acciones ─────────────────────────

export type EstadoPersonaje = {
  dx: number;
  dy: number;
  escala: number;
  /** Escala vertical extra (asentir, sollozar). */
  estirar: number;
  rot: number;
  /** -1 cuando está volteado horizontalmente. */
  volteo: number;
  aplastar: number;
  deEspaldas: boolean;
  bofetada: number;
  encima: boolean;
  /** Mirada forzada por una acción (negar con la cabeza); null: la decide la escena. */
  mirada: number | null;
  /** Apertura de ojos forzada (desmayo, beso); null: parpadeo normal. */
  ojos: number | null;
  /** Expresión forzada por una acción (sollozar, besar); null: la del guion. */
  expresion: string | null;
};

export type Contexto = {
  escena: Escena;
  ts: number;
  te: number;
  lineas: LineaTiempo[];
  pos: ReturnType<typeof colocar>;
};

const primeraLinea = (ctx: Contexto, id: string) => ctx.lineas.find((l) => l.speaker === id && l.kind === "line");
const ultimaLinea = (ctx: Contexto, id: string) =>
  [...ctx.lineas].reverse().find((l) => l.speaker === id && l.kind === "line");

/** Momento en el que ocurre la acción: cuando el personaje empieza a hablar, o poco después de empezar la escena. */
export const momentoAccion = (ctx: Contexto, c: PersonajeEnEscena) => {
  if (c.action === "turn-away") {
    const u = ultimaLinea(ctx, c.id);
    return u ? u.end + 0.2 : ctx.ts + 1.2;
  }
  const p = primeraLinea(ctx, c.id);
  if (c.action === "slap") return p ? p.start + 0.35 : ctx.ts + 0.9;
  return p ? p.start : ctx.ts + 0.6;
};

/** A quién va dirigida una bofetada o un abrazo: el personaje más cercano. */
export const objetivo = (ctx: Contexto, c: PersonajeEnEscena) => {
  const x = ctx.pos[c.id]?.x ?? 540;
  let mejor: PersonajeEnEscena | null = null;
  let dist = Infinity;
  for (const o of ctx.escena.characters) {
    if (o.id === c.id) continue;
    const d = Math.abs((ctx.pos[o.id]?.x ?? 540) - x);
    if (d < dist) {
      dist = d;
      mejor = o;
    }
  }
  return mejor;
};

export const estadoPersonaje = (ctx: Contexto, c: PersonajeEnEscena, t: number): EstadoPersonaje => {
  const { ts, te } = ctx;
  const x = ctx.pos[c.id]?.x ?? 540;
  const lado = x < 540 ? -1 : x > 540 ? 1 : 0;
  const e: EstadoPersonaje = {
    dx: 0, dy: 0, escala: 1, estirar: 1, rot: 0, volteo: 1, aplastar: 1,
    deEspaldas: false, bofetada: 0, encima: false, mirada: null, ojos: null, expresion: null,
  };

  // Respiración en reposo.
  const fase = random(c.id) * Math.PI * 2;
  e.dy += Math.sin(t * 1.9 + fase) * 5;
  e.escala *= 1 + 0.006 * Math.sin(t * 1.9 + fase + 0.6);

  const tm = momentoAccion(ctx, c);
  const fuera = 650;
  switch (c.action) {
    case "enter-left":
      e.dx -= (1 - suave((t - ts) / 0.75)) * (x + fuera);
      break;
    case "enter-right":
      e.dx += (1 - suave((t - ts) / 0.75)) * (ANCHO - x + fuera);
      break;
    case "exit-left":
      e.dx -= suaveIO((t - (te - 0.9)) / 0.75) * (x + fuera);
      break;
    case "exit-right":
      e.dx += suaveIO((t - (te - 0.9)) / 0.75) * (ANCHO - x + fuera);
      break;
    case "shake": {
      const k = t - tm;
      if (k >= 0 && k <= 0.7) e.dx += Math.sin(k * Math.PI * 2 * 6) * 20 * (1 - k / 0.7);
      break;
    }
    case "turn-away": {
      const k = (t - tm) / 0.35;
      if (k >= 0) {
        e.aplastar = k < 1 ? Math.max(0.05, Math.abs(Math.cos(k * Math.PI))) : 1;
        e.deEspaldas = k >= 0.5;
        e.dx += suave(k) * (lado || 1) * 50;
        e.dy += suave(k) * 10;
      }
      break;
    }
    case "approach": {
      const k = suaveIO((t - ts) / 1.4);
      e.escala *= 0.86 + 0.2 * k;
      e.dx += (1 - k) * (lado || 1) * 150 - k * lado * 50;
      break;
    }
    case "hug": {
      const o = objetivo(ctx, c);
      if (o) {
        const k = suave((t - tm) / 0.9);
        const ox = ctx.pos[o.id]?.x ?? 540;
        e.dx += (ox - x) * 0.42 * k;
        e.rot += Math.sign(ox - x) * 7 * k;
        e.encima = true;
      }
      break;
    }
    case "slap": {
      const o = objetivo(ctx, c);
      if (o) {
        const dir = Math.sign((ctx.pos[o.id]?.x ?? 540) - x) || 1;
        const k = t - tm;
        if (k >= 0 && k < 0.12) e.dx += dir * 110 * (k / 0.12);
        else if (k >= 0.12 && k < 0.5) e.dx += dir * 110 * (1 - suave((k - 0.12) / 0.38));
        if (k >= 0 && k < 0.5) e.rot += dir * 6 * Math.sin((k / 0.5) * Math.PI);
        e.encima = true;
      }
      break;
    }
  }

  // Efecto en quien recibe una bofetada.
  for (const otro of ctx.escena.characters) {
    if (otro.action !== "slap" || otro.id === c.id) continue;
    if (objetivo(ctx, otro)?.id !== c.id) continue;
    const golpe = momentoAccion(ctx, otro) + 0.1;
    const k = t - golpe;
    if (k >= 0) {
      const dirGolpe = Math.sign(x - (ctx.pos[otro.id]?.x ?? 540)) || 1;
      if (k < 0.6) {
        e.dx += dirGolpe * 40 * Math.sin(Math.min(1, k / 0.15) * Math.PI / 2) * (1 - k / 0.6);
        e.rot += dirGolpe * 9 * (1 - k / 0.6);
      }
      e.bofetada = interpolate(k, [0, 0.1, 2.5], [0, 1, 0.55], { extrapolateRight: "clamp" });
    }
  }
  return e;
};

/** Instantes de bofetada en la escena (para el destello y la sacudida de cámara). */
export const golpesEscena = (ctx: Contexto) =>
  ctx.escena.characters.filter((c) => c.action === "slap" && objetivo(ctx, c)).map((c) => momentoAccion(ctx, c) + 0.1);

// ───────────────────────── Cámara ─────────────────────────

export type EstadoCamara = { transform: string; fondoX: number; vineta: number };

export const camara = (ctx: Contexto, t: number): EstadoCamara => {
  const { escena, ts, te } = ctx;
  const p = suaveIO((t - ts) / Math.max(0.5, te - ts));
  let z = 1;
  let F = { x: 540, y: 1150 };
  let destino = F;
  let k = 0;
  let fondoX = FONDO_CENTRO_X;
  let vineta = 0;

  let tipo = escena.camera;
  const target = escena.cameraTarget ? ctx.pos[escena.cameraTarget] : undefined;
  if (tipo === "dramatic-zoom" && !target) tipo = "zoom-in";

  switch (tipo) {
    case "zoom-in":
      z = 1 + 0.16 * p;
      break;
    case "zoom-out":
      z = 1.16 - 0.16 * p;
      break;
    case "pan-left":
      fondoX = interpolate(p, [0, 1], [-330, -30]);
      break;
    case "pan-right":
      fondoX = interpolate(p, [0, 1], [-30, -330]);
      break;
    case "dramatic-zoom": {
      const primera = ctx.lineas.find((l) => l.speaker === escena.cameraTarget && l.kind === "line");
      const tm = primera ? primera.start - 0.15 : ts + 0.5;
      k = Easing.out(Easing.back(1.4))(sujetar((t - tm) / 0.32));
      F = { x: target!.x, y: target!.caraY };
      destino = { x: 540, y: 1080 };
      z = 1 + 1.35 * k;
      vineta = 0.65 * sujetar((t - tm) / 0.32);
      break;
    }
  }
  const fp = { x: F.x + (destino.x - F.x) * k, y: F.y + (destino.y - F.y) * k };
  const tx = fp.x - z * F.x;
  const ty = fp.y - z * F.y;
  return { transform: `translate(${tx}px, ${ty}px) scale(${z})`, fondoX, vineta };
};
