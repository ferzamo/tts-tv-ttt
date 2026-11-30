// Tipos de los datos que recibe la plantilla. Los construye scripts/lib/props.mjs
// a partir de historia.json, la parte que toca y salida/tiempos.json.

export type Colores = {
  skin: string;
  hair: string;
  outfit: string;
  eyes: string;
  lips: string;
};

export type DatosPersonaje = {
  id: string;
  nombre: string;
  /** Color del nombre en los subtítulos. */
  color: string;
  colores: Colores;
  genero: "female" | "male";
  /** Animal antropomórfico: el programa le dibuja hocico y nariz de animal. */
  animal?: boolean;
  /** Texto en el pecho de su camiseta (p. ej. el signo del zodiaco), o null. */
  camiseta?: string | null;
  /** SVG completo que cumple el contrato (viewBox 0 0 600 800, 3 grupos o 5 con los brazos). */
  svg: string;
  /** Brazos articulados que se pueden mover (gestos); si no, los brazos (si los tiene) quedan quietos. */
  brazos?: boolean;
};

export type PersonajeEnEscena = {
  id: string;
  position: string;
  /** normal, front (en primer plano, de espaldas a cámara a un lado) o back (al fondo). Ausente: normal. */
  depth?: string;
  expression: string;
  action: string;
};

/** Lo que hace un personaje cuando empieza a sonar una línea (de cualquiera, también del narrador). */
export type AccionLinea = {
  character: string;
  action: string;
  /** A quién va dirigida (push, slap, hug, kiss, walk-to…); null: el personaje más cercano. */
  target?: string | null;
};

/** Objeto que un personaje saca o enseña al empezar una línea; lo sostiene hasta el final de la escena. */
export type ObjetoLinea = {
  character: string;
  item: string;
};

export type LineaGuion = {
  speaker: string;
  text: string;
  expression?: string | null;
  /** Ausente en las historias de antes de las acciones por línea. */
  action?: AccionLinea | null;
  prop?: ObjetoLinea | null;
  /** Plano de reacción: la cámara corta a la cara de quien escucha, que cambia de expresión. */
  reaction?: ReaccionLinea | null;
  /** Plano de la línea; ausente o null: lo elige el montaje automático (src/planos.ts). */
  shot?: PlanoLinea | null;
};

/**
 * master: el plano de la escena (su cámara). close-up: primer plano de `character`.
 * detail: plano detalle del objeto que se saca en la línea (o del último que se sacó).
 */
export type PlanoLinea = {
  type: string;
  character?: string | null;
};

export type ReaccionLinea = {
  character: string;
  expression: string;
};

export type Escena = {
  background: string;
  /** Cómo se entra en esta escena desde la anterior; ausente o null: se elige sola. */
  transition?: string | null;
  camera: string;
  cameraTarget?: string | null;
  characters: PersonajeEnEscena[];
  lines: LineaGuion[];
};

export type Palabra = { text: string; start: number; end: number };

export type LineaTiempo = {
  /** mp3 dentro de salida/audio/, o null con tiempos simulados (sin audio). */
  file: string | null;
  kind: "hook" | "recap" | "line";
  speaker: string;
  /** Escena a la que pertenece (el hook y el resumen van con la escena 0). */
  scene: number;
  /** Índice de la línea dentro de la escena, o null para hook/resumen. */
  line: number | null;
  text: string;
  expression: string | null;
  /** Segundos globales. */
  start: number;
  end: number;
  words: Palabra[];
};

export type Tiempos = {
  fps: number;
  durationInFrames: number;
  /** Fotograma en el que termina la portada con el hook. */
  hookEndFrame: number;
  /** Fotograma en el que aparece "Continuará…" o "Fin". */
  finalStartFrame: number;
  scenes: { start: number; frames: number }[];
  lines: LineaTiempo[];
  simulado?: boolean;
};

export type DatosVideo = {
  titulo: string;
  parte: number;
  totalPartes: number;
  hook: string;
  esFinal: boolean;
  personajes: Record<string, DatosPersonaje>;
  fondos: Record<string, string>;
  escenas: Escena[];
  tiempos: Tiempos;
  /** Música de fondo; null (o ausente en props.json antiguos) si no hay. */
  musica?: Musica | null;
  /** Efectos de sonido disponibles: id → mp3 dentro de salida/ y volumen (0-1). Ausente: sin efectos. */
  efectos?: Record<string, { archivo: string; volumen: number }>;
};

export type Musica = {
  id: string;
  /** mp3 dentro de salida/ (p. ej. "musica/the-drama.mp3"). */
  archivo: string;
  /** Volumen base mientras se habla (0-1). */
  volumen: number;
  /** Segundos de la pista que se saltan al empezar (para que su final caiga en el cierre). */
  desde?: number;
  /** Si se repite cuando el vídeo dura más que la pista. */
  repetir?: boolean;
  /**
   * Pistas con final propio más cortas que el vídeo: otra copia que entra en el segundo `en`
   * del vídeo por el segundo `desde` de la pista, con un fundido cruzado.
   */
  relevo?: { en: number; desde: number } | null;
};
