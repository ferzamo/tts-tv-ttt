// Objetos que los personajes sacan o enseñan en una línea (catalogos.json → props).
// Se dibujan por código, centrados en (0, 0) y de unos 140 de alto, con dos manos
// del color de piel del personaje que los sujetan por abajo.
import React from "react";
import { Easing } from "remotion";
import catalogos from "./catalogos.json";
import { oscurecer } from "./color";

const Carta: React.FC = () => (
  <g transform="rotate(-6)">
    <rect x={-52} y={-66} width={104} height={132} rx={4} fill="#f7efdc" stroke="#c9b48a" strokeWidth={3} />
    {[-40, -24, -8, 8, 24].map((y, i) => (
      <path key={y} d={`M -38 ${y} Q ${-10 + i * 3} ${y - 4} ${i % 2 ? 30 : 36} ${y}`} fill="none" stroke="#5a6fa8" strokeWidth={3} strokeLinecap="round" />
    ))}
    <path d="M 4 44 Q 18 36 34 44" fill="none" stroke="#5a6fa8" strokeWidth={3} strokeLinecap="round" />
    <circle cx={-28} cy={46} r={11} fill="#b3122e" />
    <circle cx={-28} cy={46} r={6} fill="none" stroke="#7d0a1f" strokeWidth={2} />
  </g>
);

const Documento: React.FC = () => (
  <g transform="rotate(4)">
    <rect x={-50} y={-68} width={100} height={136} rx={3} fill="#ffffff" stroke="#9aa3ad" strokeWidth={3} />
    <rect x={-50} y={-68} width={100} height={22} fill="#2f5d8a" />
    {[-30, -18, -6, 6].map((y) => (
      <rect key={y} x={-38} y={y} width={y === 6 ? 46 : 76} height={5} rx={2} fill="#b8c0c8" />
    ))}
    <rect x={-38} y={20} width={76} height={18} rx={2} fill="#e9eef3" stroke="#9aa3ad" strokeWidth={2} />
    <rect x={-34} y={26} width={40} height={6} rx={2} fill="#c0392b" />
    <circle cx={26} cy={52} r={12} fill="none" stroke="#c0392b" strokeWidth={3} />
    <path d="M 20 52 L 25 57 L 33 47" fill="none" stroke="#c0392b" strokeWidth={3} strokeLinecap="round" />
  </g>
);

const Foto: React.FC = () => (
  <g transform="rotate(-8)">
    <rect x={-54} y={-62} width={108} height={124} rx={3} fill="#fbfbf6" stroke="#cfcab8" strokeWidth={2} />
    <rect x={-44} y={-52} width={88} height={88} fill="#f2b880" />
    <rect x={-44} y={-6} width={88} height={42} fill="#3f7fa8" />
    <circle cx={22} cy={-24} r={12} fill="#ffe6a3" />
    <circle cx={-14} cy={4} r={9} fill="#3a2a22" />
    <path d="M -27 36 Q -14 10 -1 36 Z" fill="#3a2a22" />
    <circle cx={10} cy={2} r={10} fill="#3a2a22" />
    <path d="M -4 36 Q 10 8 24 36 Z" fill="#3a2a22" />
  </g>
);

const Telefono: React.FC<{ tiempo: number }> = ({ tiempo }) => (
  <g transform="rotate(-4)">
    <rect x={-34} y={-68} width={68} height={136} rx={12} fill="#1d1d24" />
    <rect x={-28} y={-58} width={56} height={114} rx={6} fill="#bfe3ff" />
    <rect x={-22} y={-48} width={34} height={14} rx={6} fill="#ffffff" />
    <rect x={-10} y={-28} width={34} height={14} rx={6} fill="#57c26b" />
    <rect x={-22} y={-8} width={40} height={14} rx={6} fill="#ffffff" />
    {/* Mensaje nuevo que parpadea */}
    <rect x={-10} y={12} width={34} height={14} rx={6} fill="#57c26b" opacity={0.55 + 0.45 * Math.sin(tiempo * 6)} />
    <rect x={-8} y={60} width={16} height={3} rx={1.5} fill="#55555f" />
  </g>
);

const Anillo: React.FC<{ tiempo: number }> = ({ tiempo }) => {
  const brillo = 0.6 + 0.4 * Math.sin(tiempo * 5);
  return (
    <g>
      <path d="M -50 0 L 50 0 L 44 46 L -44 46 Z" fill="#7a0f2b" />
      <rect x={-46} y={0} width={92} height={18} fill="#5c0a20" />
      <path d="M -50 0 L -44 -56 L 44 -56 L 50 0 Z" fill="#8e1535" />
      <path d="M -40 -6 L -36 -48 L 36 -48 L 40 -6 Z" fill="#f0e6ea" opacity={0.25} />
      <ellipse cx={0} cy={2} rx={22} ry={9} fill="none" stroke="#e8c15a" strokeWidth={6} />
      <path d="M -10 -8 L 0 -22 L 10 -8 L 0 -2 Z" fill="#dff6ff" stroke="#9fd0e8" strokeWidth={2} />
      <g opacity={brillo} stroke="#ffffff" strokeWidth={3} strokeLinecap="round">
        <path d="M 16 -30 L 16 -18 M 10 -24 L 22 -24" />
        <path d="M -20 -36 L -20 -28 M -24 -32 L -16 -32" />
      </g>
    </g>
  );
};

const Copa: React.FC<{ tiempo: number }> = ({ tiempo }) => {
  const ola = Math.sin(tiempo * 3) * 3;
  return (
    <g>
      <path d="M -36 -66 L 36 -66 Q 40 -10 0 6 Q -40 -10 -36 -66 Z" fill="#ffffff" fillOpacity={0.35} stroke="#d8e4ea" strokeWidth={3} />
      <path d={`M -34 ${-38 + ola} Q 0 ${-44 - ola} 34 ${-38 - ola} Q 32 -8 0 4 Q -32 -8 -34 ${-38 + ola} Z`} fill="#8a0c2a" />
      <rect x={-3} y={6} width={6} height={44} fill="#e3edf2" />
      <ellipse cx={0} cy={52} rx={28} ry={7} fill="#e3edf2" stroke="#c4d3da" strokeWidth={2} />
      <path d="M -24 -58 Q -26 -34 -16 -18" fill="none" stroke="#ffffff" strokeWidth={4} strokeLinecap="round" opacity={0.7} />
    </g>
  );
};

const Ramo: React.FC = () => {
  const flores = [
    { x: -26, y: -40, c: "#e0245e" },
    { x: 6, y: -54, c: "#ff6f91" },
    { x: 32, y: -36, c: "#e0245e" },
    { x: -6, y: -26, c: "#ffd1dc" },
    { x: 20, y: -14, c: "#ff6f91" },
    { x: -30, y: -12, c: "#ffd1dc" },
  ];
  return (
    <g>
      {[-40, -10, 26, 44].map((x, i) => (
        <ellipse key={i} cx={x} cy={-20 + (i % 2) * 14} rx={14} ry={7} fill="#3f8f4a" transform={`rotate(${i * 40 - 60} ${x} ${-20 + (i % 2) * 14})`} />
      ))}
      {flores.map((f, i) => (
        <g key={i}>
          <circle cx={f.x} cy={f.y} r={17} fill={f.c} />
          <circle cx={f.x} cy={f.y} r={10} fill={oscurecer(f.c, 0.18)} />
          <path d={`M ${f.x - 5} ${f.y} Q ${f.x} ${f.y - 7} ${f.x + 5} ${f.y}`} fill="none" stroke={oscurecer(f.c, 0.35)} strokeWidth={2} />
        </g>
      ))}
      <path d="M -44 -2 L 44 -2 L 10 70 L -10 70 Z" fill="#f5e6c8" stroke="#d9c49c" strokeWidth={3} />
      <path d="M -14 30 Q 0 22 14 30 L 10 40 Q 0 34 -10 40 Z" fill="#c2185b" />
    </g>
  );
};

const Bebe: React.FC<{ piel: string }> = ({ piel }) => (
  <g transform="rotate(-10)">
    <ellipse cx={0} cy={6} rx={60} ry={50} fill="#f4f1fb" stroke="#d6cfe8" strokeWidth={3} />
    <path d="M -58 14 Q 0 -6 58 14 Q 50 54 0 58 Q -50 54 -58 14 Z" fill="#cfe3f7" />
    <circle cx={-6} cy={-12} r={27} fill={piel} />
    <path d="M -18 -14 Q -14 -10 -10 -14 M 0 -14 Q 4 -10 8 -14" fill="none" stroke="#5b3a2e" strokeWidth={2.4} strokeLinecap="round" />
    <circle cx={-4} cy={-2} r={3} fill="#e98a8a" />
    <circle cx={-20} cy={-4} r={5} fill="#ff9aa8" opacity={0.5} />
    <circle cx={10} cy={-4} r={5} fill="#ff9aa8" opacity={0.5} />
    <path d="M -30 -26 Q -6 -48 18 -26" fill="none" stroke="#d6cfe8" strokeWidth={6} strokeLinecap="round" />
  </g>
);

const DIBUJOS: Record<string, React.FC<{ tiempo: number; piel: string }>> = {
  letter: Carta,
  document: Documento,
  photo: Foto,
  phone: Telefono,
  ring: Anillo,
  "wine-glass": Copa,
  bouquet: Ramo,
  baby: Bebe,
};

// Cada objeto del catálogo tiene que saber dibujarse: si falta, el render falla al cargar.
for (const o of catalogos.props) {
  if (!DIBUJOS[o]) throw new Error(`Objeto sin dibujar: ${o}`);
}

const Mano: React.FC<{ x: number; y: number; piel: string; lado: number }> = ({ x, y, piel, lado }) => (
  <g transform={`translate(${x} ${y}) rotate(${lado * 20})`}>
    <ellipse cx={0} cy={0} rx={17} ry={14} fill={piel} stroke={oscurecer(piel, 0.25)} strokeWidth={2.5} />
    <path d={`M ${-lado * 4} -10 Q ${-lado * 12} -4 ${-lado * 6} 6`} fill="none" stroke={oscurecer(piel, 0.25)} strokeWidth={2} strokeLinecap="round" />
  </g>
);

export type PropsObjeto = {
  item: string;
  /** Segundos desde que lo saca. */
  k: number;
  tiempo: number;
  piel: string;
  /** Hacia qué lado lo enseña (-1 izquierda, 1 derecha). */
  lado: number;
  /** Sin las manos dibujadas por código (lo sujetan los brazos articulados del personaje). */
  sinManos?: boolean;
};

/** Dónde queda el objeto en el dibujo del personaje y cuánto ha entrado (para llevarle las manos). */
export const posicionObjeto = (k: number, lado: number) => {
  const entrada = Easing.out(Easing.back(1.6))(Math.max(0, Math.min(1, k / 0.45)));
  return { x: 300 + lado * 70, y: 600 + (1 - entrada) * 200, escala: 0.6 + 0.4 * entrada, entrada };
};

/** El objeto en las manos, en coordenadas del personaje (viewBox 600×800). Entra desde abajo con un brillo. */
export const ObjetoEnMano: React.FC<PropsObjeto> = ({ item, k, tiempo, piel, lado, sinManos }) => {
  const Dibujo = DIBUJOS[item];
  if (!Dibujo) return null;
  const { x, y, escala } = posicionObjeto(k, lado);
  const balanceo = Math.sin(tiempo * 1.7) * 2.5 + lado * 4;
  const brillo = k < 1 ? Math.max(0, Math.sin((k / 1) * Math.PI)) : 0;
  return (
    <g transform={`translate(${x} ${y}) rotate(${balanceo}) scale(${escala})`}>
      {brillo > 0 && <circle cx={0} cy={0} r={110} fill="#fff8d6" opacity={brillo * 0.45} />}
      <Dibujo tiempo={tiempo} piel={piel} />
      {!sinManos && <Mano x={-48} y={50} piel={piel} lado={-1} />}
      {!sinManos && <Mano x={48} y={50} piel={piel} lado={1} />}
    </g>
  );
};

/** Alto en pantalla del objeto en un plano detalle. */
const ALTO_DETALLE = 580;
/** Centro del objeto en un plano detalle: bajo los subtítulos y sobre los botones de TikTok. */
const Y_DETALLE = 1250;

/**
 * Plano detalle: el objeto grande en el centro de la pantalla, en las manos de quien lo sostiene
 * (la escena se ve detrás, desenfocada). Se acerca despacio y brilla un momento al entrar.
 * `k`: segundos desde el corte; `dur`: lo que dura el plano.
 */
export const ObjetoDetalle: React.FC<{ item: string; k: number; dur: number; tiempo: number; piel: string; lado: number }> = ({
  item,
  k,
  dur,
  tiempo,
  piel,
  lado,
}) => {
  const Dibujo = DIBUJOS[item];
  if (!Dibujo) return null;
  const escala = (ALTO_DETALLE / 140) * (1 + 0.06 * Math.min(1, k / Math.max(1, dur)));
  const giro = Math.sin(tiempo * 1.3) * 1.5 + lado * 3;
  const flota = Math.sin(tiempo * 1.7) * 6;
  const destello = k < 0.8 ? Math.sin((Math.max(0, k) / 0.8) * Math.PI) : 0;
  return (
    <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <radialGradient id="detalle-luz" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff4d6" stopOpacity={0.5} />
          <stop offset="100%" stopColor="#fff4d6" stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse cx={540} cy={Y_DETALLE} rx={430} ry={430} fill="url(#detalle-luz)" opacity={0.6 + 0.4 * destello} />
      <g transform={`translate(540 ${Y_DETALLE + flota}) rotate(${giro}) scale(${escala})`}>
        <Dibujo tiempo={tiempo} piel={piel} />
        <Mano x={-48} y={50} piel={piel} lado={-1} />
        <Mano x={48} y={50} piel={piel} lado={1} />
      </g>
    </svg>
  );
};
