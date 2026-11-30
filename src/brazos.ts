// Brazos articulados de los personajes (los dibujados desde que existe el contrato con brazos).
//
// El SVG trae cada brazo colgando en dos grupos: `brazo-izq` (el de la izquierda del dibujo, con
// el hombro y el brazo hasta el codo) y, dentro, `antebrazo-izq` (antebrazo y mano); igual a la
// derecha. Las articulaciones están en puntos fijos del contrato (ARTICULACIONES).
//
// Cada pose dice dónde quedan el codo y la muñeca. Cada tramo (hombro→codo, codo→muñeca) gira
// hasta su nueva dirección y se acorta a lo largo si hace falta: es el escorzo de los recortes
// animados, que hace que un brazo que viene hacia la cámara (para taparse la cara, llevarse la
// mano a la boca…) se vea corto. El ancho no cambia.
//
// Todo son funciones puras del tiempo, en coordenadas del dibujo (viewBox 600×800).

export type Punto = { x: number; y: number };
export type Lado = "izq" | "der";
/** Dónde quedan el codo y la muñeca (el hombro no se mueve). */
export type PoseBrazo = { codo: Punto; muneca: Punto };
export type Pose = Record<Lado, PoseBrazo>;

export const ARTICULACIONES: Record<Lado, { hombro: Punto; codo: Punto; muneca: Punto }> = {
  izq: { hombro: { x: 160, y: 490 }, codo: { x: 140, y: 650 }, muneca: { x: 138, y: 790 } },
  der: { hombro: { x: 440, y: 490 }, codo: { x: 460, y: 650 }, muneca: { x: 462, y: 790 } },
};

export const GESTOS = ["point", "cover-face", "hand-on-heart", "hand-to-mouth", "hands-on-hips"];

const enReposo = (lado: Lado): PoseBrazo => ({ codo: ARTICULACIONES[lado].codo, muneca: ARTICULACIONES[lado].muneca });
export const REPOSO: Pose = { izq: enReposo("izq"), der: enReposo("der") };

const GRADOS = 180 / Math.PI;
const angulo = (a: Punto, b: Punto) => Math.atan2(b.y - a.y, b.x - a.x);
const distancia = (a: Punto, b: Punto) => Math.hypot(b.x - a.x, b.y - a.y);
const mezcla = (a: Punto, b: Punto, p: number): Punto => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p });
/** La pose del lado derecho a partir de la del izquierdo (el dibujo es simétrico respecto a x=300). */
const espejo = (p: Punto): Punto => ({ x: 600 - p.x, y: p.y });

/**
 * Transformación SVG que lleva el tramo a→b (en reposo) a a2→b2: lo gira y lo acorta o alarga
 * solo a lo largo (entre 0,15 y 1,05 veces), sin cambiar el ancho.
 */
export const transformarTramo = (a: Punto, b: Punto, a2: Punto, b2: Punto) => {
  const k = Math.max(0.15, Math.min(1.05, distancia(a2, b2) / distancia(a, b)));
  const giro = angulo(a2, b2) * GRADOS;
  const original = angulo(a, b) * GRADOS;
  const f = (v: number) => v.toFixed(2);
  return `translate(${f(a2.x)} ${f(a2.y)}) rotate(${f(giro)}) scale(${f(k)} 1) rotate(${f(-original)}) translate(${f(-a.x)} ${f(-a.y)})`;
};

/**
 * Pose de cada gesto, para el brazo de la izquierda del dibujo (el de la derecha es su espejo).
 * `uno`: el gesto se hace con un solo brazo (el que diga objetivosGesto).
 */
const GESTO_IZQ: Record<string, { pose: PoseBrazo; uno?: boolean }> = {
  // El brazo viene hacia la cámara (el codo, delante del pecho) y la mano tapa el ojo.
  "cover-face": { pose: { codo: { x: 214, y: 452 }, muneca: { x: 258, y: 306 } } },
  // La mano a la boca: el codo delante, la muñeca bajo la barbilla.
  "hand-to-mouth": { pose: { codo: { x: 222, y: 530 }, muneca: { x: 292, y: 402 } }, uno: true },
  // La mano cruza hasta el corazón (al otro lado del pecho).
  "hand-on-heart": { pose: { codo: { x: 182, y: 610 }, muneca: { x: 300, y: 568 } }, uno: true },
  // El brazo estirado hacia un lado, un poco por encima del hombro.
  point: { pose: { codo: { x: 2, y: 470 }, muneca: { x: -138, y: 440 } }, uno: true },
  // Los codos hacia fuera y las manos en la cintura.
  "hands-on-hips": { pose: { codo: { x: 82, y: 632 }, muneca: { x: 184, y: 752 } } },
};

/**
 * Qué brazos hace cada gesto y a qué pose van. `dir`: hacia qué lado del dibujo queda a quien se
 * dirige (−1 izquierda, 1 derecha): se señala con el brazo de ese lado y la mano a la boca va con
 * el contrario.
 */
export const objetivosGesto = (tipo: string, dir: number): Partial<Pose> => {
  const g = GESTO_IZQ[tipo];
  if (!g) return {};
  const derecha = { codo: espejo(g.pose.codo), muneca: espejo(g.pose.muneca) };
  if (!g.uno) return { izq: g.pose, der: derecha };
  const hacia: Lado = dir >= 0 ? "der" : "izq";
  const lado: Lado = tipo === "point" ? hacia : tipo === "hand-to-mouth" ? (hacia === "der" ? "izq" : "der") : "izq";
  return { [lado]: lado === "izq" ? g.pose : derecha };
};

export type EntradaPose = {
  /** Gesto de la acción de línea: cuál, cuánto (0-1) y hacia dónde. */
  gesto?: { tipo: string; p: number; dir: number } | null;
  /** Gesto al hablar (0-1): la mano del lado de quien escucha sube un poco, como explicando. */
  manos?: number;
  /** Hacia dónde queda quien escucha (para el gesto al hablar). */
  dir?: number;
  tiempo: number;
  /** Fase propia del personaje, para que no se balanceen todos a la vez. */
  fase?: number;
  /** Objeto que sostiene (src/Objetos.tsx, posicionObjeto): las dos manos van a sujetarlo. */
  objeto?: { x: number; y: number; entrada: number } | null;
};

const suave = (v: number) => {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
};

const hacia = (pose: PoseBrazo, destino: PoseBrazo, p: number): PoseBrazo => ({
  codo: mezcla(pose.codo, destino.codo, p),
  muneca: mezcla(pose.muneca, destino.muneca, p),
});

/** Pose de los dos brazos en un instante. */
export const poseBrazos = ({ gesto, manos = 0, dir = 0, tiempo, fase = 0, objeto }: EntradaPose): Pose => {
  const pose: Pose = { izq: enReposo("izq"), der: enReposo("der") };
  // Con un objeto, las dos manos lo sujetan por abajo, a los lados.
  if (objeto && objeto.entrada > 0.001) {
    const p = Math.min(1, objeto.entrada);
    pose.izq = hacia(pose.izq, { codo: { x: 168, y: 655 }, muneca: { x: objeto.x - 50, y: objeto.y + 95 } }, p);
    pose.der = hacia(pose.der, { codo: { x: 432, y: 655 }, muneca: { x: objeto.x + 50, y: objeto.y + 95 } }, p);
  }
  // Al hablar, el antebrazo del lado de quien escucha sube hacia delante, como explicando.
  if (manos > 0.001) {
    const lado: Lado = dir >= 0 ? "der" : "izq";
    const explicando = { codo: { x: 150, y: 640 }, muneca: { x: 205, y: 655 } };
    pose[lado] = hacia(pose[lado], lado === "izq" ? explicando : { codo: espejo(explicando.codo), muneca: espejo(explicando.muneca) }, 0.8 * manos);
  }
  if (gesto && gesto.p > 0.001) {
    const p = suave(gesto.p);
    for (const [lado, destino] of Object.entries(objetivosGesto(gesto.tipo, gesto.dir)) as [Lado, PoseBrazo][]) {
      pose[lado] = hacia(pose[lado], destino, p);
    }
  }
  // Balanceo leve con la respiración: el brazo entero gira un poco por el hombro.
  const vaiven = (1.2 * Math.sin(tiempo * 1.9 + fase)) / GRADOS;
  for (const [lado, signo] of [["izq", 1], ["der", -1]] as const) {
    const S = ARTICULACIONES[lado].hombro;
    const girar = (q: Punto): Punto => {
      const c = Math.cos(signo * vaiven);
      const s = Math.sin(signo * vaiven);
      return { x: S.x + (q.x - S.x) * c - (q.y - S.y) * s, y: S.y + (q.x - S.x) * s + (q.y - S.y) * c };
    };
    pose[lado] = { codo: girar(pose[lado].codo), muneca: girar(pose[lado].muneca) };
  }
  return pose;
};
