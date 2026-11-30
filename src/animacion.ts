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

/** Escala extra de quien está en primer plano (front) o al fondo (back). */
export const ESCALA_FRONT = 1.2;
export const ESCALA_BACK = 0.8;

export type Colocacion = {
  x: number;
  escala: number;
  caraY: number;
  /** Línea de la cintura (los de atrás un poco más arriba). */
  baseY: number;
  depth: string;
};

/**
 * Posición X (centro) y escala de cada personaje según cuántos hay en la escena y su profundidad.
 * Los de primer plano (front) van pegados a un borde y medio fuera de cuadro; los demás se
 * reparten el resto como si no estuvieran, apartándose un poco de ese lado.
 */
export const colocar = (escena: Escena) => {
  const profundidad = (c: PersonajeEnEscena) => (c.depth === "front" && c.position !== "center" ? "front" : c.depth === "back" ? "back" : "normal");
  const delante = escena.characters.filter((c) => profundidad(c) === "front");
  const resto = escena.characters.filter((c) => profundidad(c) !== "front");
  const n = resto.length;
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
  const ordenados = [...resto].sort((a, b) => orden.indexOf(a.position) - orden.indexOf(b.position));
  // Si hay alguien en primer plano, el resto se aparta de su lado.
  const ladoDelante = delante.length === 1 ? (delante[0].position === "left" ? -1 : 1) : 0;
  const res: Record<string, Colocacion> = {};
  for (const c of escena.characters) {
    const depth = profundidad(c);
    let x: number;
    let esc = escala;
    let baseY = BASE_Y;
    if (depth === "front") {
      esc = 1.34 * ESCALA_FRONT;
      x = c.position === "left" ? 130 : ANCHO - 130;
    } else {
      x = n <= 1 ? (tabla[c.position] ?? 540) : huecos[ordenados.indexOf(c)];
      if (n <= 1 && ladoDelante) x = 540 - ladoDelante * 110;
      else x -= ladoDelante * 70;
      if (depth === "back") {
        esc = escala * ESCALA_BACK;
        baseY = BASE_Y - 40;
      }
    }
    const top = baseY - 800 * esc;
    res[c.id] = { x, escala: esc, caraY: top + CARA.y * esc, baseY, depth };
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
  /** Mirada vertical forzada (-1 arriba, 1 abajo); null: la decide la actuación. */
  miradaY: number | null;
  /** Cejas levantadas (+) o fruncidas (−), en unidades del dibujo. */
  cejas: number;
  /** Párpado superior caído extra (0-1). */
  parpado: number;
  /** Ojos más abiertos (>1) por un susto. */
  ojo: number;
  /** Opacidad (0 antes de una aparición). */
  visible: number;
  /** Silueta a contraluz (0-1). */
  silueta: number;
  /** Puerta de luz detrás (0-1). */
  puerta: number;
  /** Gesto con los brazos (acción de línea): cuál, cuánto (0-1) y hacia dónde queda a quien va dirigido. */
  gesto: { tipo: string; p: number; dir: number } | null;
  /** Gesto con la mano al hablar (0-1). */
  manos: number;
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
    miradaY: null, cejas: 0, parpado: 0, ojo: 1, visible: 1, silueta: 0, puerta: 0, gesto: null, manos: 0,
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
        const f = curvaBofetada(t - tm);
        e.dx += dir * 110 * f;
        e.rot += dir * 6 * f;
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
      const f = curvaGolpeRecibido(k);
      e.dx += dirGolpe * 45 * f;
      e.rot += dirGolpe * 10 * f;
      e.bofetada = interpolate(k, [0, 0.1, 2.5], [0, 1, 0.55], { extrapolateRight: "clamp" });
    }
  }
  return e;
};

/**
 * Centro de la cara de un personaje en la escena, con su estado: el dibujo gira y se escala desde
 * el centro de su borde de abajo, así que al inclinarse la cabeza se desplaza mucho más que el cuerpo.
 */
export const centroCara = (p: Colocacion, e: EstadoPersonaje): Punto => {
  const d = (800 - CARA.y) * p.escala * e.escala * e.estirar;
  const a = (e.rot * Math.PI) / 180;
  return { x: p.x + e.dx + d * Math.sin(a), y: p.baseY + e.dy - d * Math.cos(a) };
};

/** Lo que dura el impacto a cámara lenta después de una bofetada. */
export const CAMARA_LENTA = 0.45;

/** Avance (0-1) de quien da la bofetada, desde que arranca: golpe rápido, impacto a cámara lenta y vuelta. */
export const curvaBofetada = (k: number) => {
  if (k < 0) return 0;
  if (k < 0.1) return k / 0.1;
  if (k < 0.1 + CAMARA_LENTA) return 1 - 0.12 * ((k - 0.1) / CAMARA_LENTA);
  if (k < 0.95) return 0.88 * (1 - suave((k - 0.1 - CAMARA_LENTA) / 0.4));
  return 0;
};

/** Sacudida (0-1) de quien la recibe, desde el impacto: lenta al principio (cámara lenta) y luego de golpe. */
export const curvaGolpeRecibido = (kk: number) => {
  if (kk < 0) return 0;
  if (kk < CAMARA_LENTA) return 0.4 * suave(kk / CAMARA_LENTA);
  if (kk < CAMARA_LENTA + 0.15) return 0.4 + 0.6 * suave((kk - CAMARA_LENTA) / 0.15);
  if (kk < CAMARA_LENTA + 0.85) return 1 - suave((kk - CAMARA_LENTA - 0.15) / 0.7);
  return 0;
};

/** Instantes de bofetada en la escena (para el destello y la sacudida de cámara). */
export type Golpe = { t: number; quien: string; objetivo: string };

export const golpesEscena = (ctx: Contexto): Golpe[] =>
  ctx.escena.characters
    .filter((c) => c.action === "slap" && objetivo(ctx, c))
    .map((c) => ({ t: momentoAccion(ctx, c) + 0.1, quien: c.id, objetivo: objetivo(ctx, c)!.id }));

// ───────────────────────── Cámara ─────────────────────────

/** Transformación de la escena a la pantalla: pantalla = s · mundo + t. */
export type Afin = { s: number; tx: number; ty: number };
export type Punto = { x: number; y: number };

export const aplicarAfin = (a: Afin, p: Punto): Punto => ({ x: a.s * p.x + a.tx, y: a.s * p.y + a.ty });

/** Zoom extra de factor z alrededor del punto de pantalla P, que además se lleva a Q. */
export const zoomEn = (a: Afin, z: number, P: Punto, Q: Punto = P): Afin => ({
  s: a.s * z,
  tx: Q.x + z * (a.tx - P.x),
  ty: Q.y + z * (a.ty - P.y),
});

export const cssAfin = (a: Afin) => `translate(${a.tx}px, ${a.ty}px) scale(${a.s})`;

/** Mezcla dos encuadres (w = 0: a; w = 1: b). */
export const mezclarAfin = (a: Afin, b: Afin, w: number): Afin => ({
  s: a.s + (b.s - a.s) * w,
  tx: a.tx + (b.tx - a.tx) * w,
  ty: a.ty + (b.ty - a.ty) * w,
});

/**
 * Alto en pantalla de la cara en un primer plano (sea cual sea la escala del personaje en la
 * escena) y altura de su centro: el pelo queda justo por debajo de los subtítulos (que acaban en
 * y=935) y la barbilla por encima de la zona de botones de TikTok (y>1536).
 */
export const CARA_PRIMER_PLANO = 470;
export const PRIMER_PLANO_Y = 1265;
/** En el dramatic-zoom la cara llega a este tamaño y altura: los ojos, bajo los subtítulos. */
export const CARA_DRAMATICA = 600;
export const DRAMATICO_Y = 1200;

/** Encuadre de primer plano: la cara (en coordenadas de la escena) en el centro, a tamaño fijo. */
export const encuadrePrimerPlano = (cara: Punto, escala: number): Afin => {
  const s = CARA_PRIMER_PLANO / (2 * 110 * escala);
  return { s, tx: ANCHO / 2 - s * cara.x, ty: PRIMER_PLANO_Y - s * cara.y };
};

/** Cuánto acompaña el fondo los movimientos de cámara (1: igual que los personajes). */
export const PARALAJE = 0.55;

/**
 * Encuadre del fondo a partir del de los personajes: se acerca menos que ellos (paralaje), así
 * que en los primeros planos parece que está más lejos. Siempre cubre todo el encuadre.
 */
export const paralaje = (a: Afin, fondoX: number): Afin => {
  const s = Math.max(1, 1 + PARALAJE * (a.s - 1));
  // El punto de la escena que la cámara de los personajes pone en el centro de la pantalla.
  const centro = { x: (ANCHO / 2 - a.tx) / a.s, y: (ALTO / 2 - a.ty) / a.s };
  const tx = ANCHO / 2 - s * centro.x;
  const ty = ALTO / 2 - s * centro.y;
  const limitar = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  return {
    s,
    tx: limitar(tx, ANCHO - s * (fondoX + FONDO_ANCHO), -s * fondoX),
    ty: limitar(ty, ALTO - s * ALTO, 0),
  };
};

export type EstadoCamara = { afin: Afin; fondoX: number; vineta: number };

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
      destino = { x: ANCHO / 2, y: DRAMATICO_Y };
      z = 1 + (CARA_DRAMATICA / (2 * 110 * target!.escala) - 1) * k;
      vineta = 0.65 * sujetar((t - tm) / 0.32);
      break;
    }
  }
  const fp = { x: F.x + (destino.x - F.x) * k, y: F.y + (destino.y - F.y) * k };
  const tx = fp.x - z * F.x;
  const ty = fp.y - z * F.y;
  return { afin: { s: z, tx, ty }, fondoX, vineta };
};
