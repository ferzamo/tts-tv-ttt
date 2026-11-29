// Rasgos faciales dibujados por código encima de la cara sin rasgos del SVG.
// Coordenadas del viewBox del personaje (600×800): cara centrada en (300, 260),
// radio ~90×110.
import React from "react";
import catalogos from "./catalogos.json";
import { mezclar, oscurecer } from "./color";
import type { Colores } from "./tipos";

type DefExpresion = {
  /** Escala vertical del ojo (1 normal, >1 muy abierto). */
  ojo: number;
  /** Párpado superior caído (0-1). */
  parpado: number;
  /** Inclinación del párpado en grados: + baja el lado interior (enfado), − el exterior (tristeza). */
  inclinacion: number;
  /** Mejillas subiendo por debajo del ojo (sonrisa), 0-1. */
  mejilla: number;
  cejas: { altura: number; angulo: number; arco: number; asim: number };
  boca: { curva: number; ancho: number; reposo: number; asim: number; forma?: "o" };
  rubor: number;
  lagrimas?: boolean;
  corazones?: boolean;
  enfado?: boolean;
  sudor?: boolean;
};

export const EXPRESIONES: Record<string, DefExpresion> = {
  neutral: {
    ojo: 1, parpado: 0.12, inclinacion: 0, mejilla: 0,
    cejas: { altura: 0, angulo: 0, arco: 4, asim: 0 },
    boca: { curva: 3, ancho: 36, reposo: 0, asim: 0 },
    rubor: 0.12,
  },
  happy: {
    ojo: 1, parpado: 0.08, inclinacion: 0, mejilla: 0.35,
    cejas: { altura: -7, angulo: -2, arco: 7, asim: 0 },
    boca: { curva: 13, ancho: 48, reposo: 0.28, asim: 0 },
    rubor: 0.3,
  },
  sad: {
    ojo: 1, parpado: 0.3, inclinacion: -14, mejilla: 0,
    cejas: { altura: -2, angulo: -16, arco: 2, asim: 0 },
    boca: { curva: -8, ancho: 34, reposo: 0, asim: 0 },
    rubor: 0.12,
  },
  crying: {
    ojo: 0.95, parpado: 0.38, inclinacion: -16, mejilla: 0.15,
    cejas: { altura: -4, angulo: -22, arco: 1, asim: 0 },
    boca: { curva: -11, ancho: 42, reposo: 0.35, asim: 0 },
    rubor: 0.38, lagrimas: true,
  },
  angry: {
    ojo: 1, parpado: 0.36, inclinacion: 18, mejilla: 0.1,
    cejas: { altura: 7, angulo: 24, arco: -1, asim: 0 },
    boca: { curva: -7, ancho: 42, reposo: 0.18, asim: 0 },
    rubor: 0.22, enfado: true,
  },
  surprised: {
    ojo: 1.3, parpado: 0, inclinacion: 0, mejilla: 0,
    cejas: { altura: -16, angulo: -3, arco: 9, asim: 0 },
    boca: { curva: 0, ancho: 26, reposo: 0.7, asim: 0, forma: "o" },
    rubor: 0.12, sudor: true,
  },
  "in-love": {
    ojo: 1.05, parpado: 0.2, inclinacion: -4, mejilla: 0.25,
    cejas: { altura: -7, angulo: -6, arco: 6, asim: 0 },
    boca: { curva: 9, ancho: 36, reposo: 0, asim: 0 },
    rubor: 0.6, corazones: true,
  },
  smug: {
    ojo: 1, parpado: 0.5, inclinacion: 4, mejilla: 0.15,
    cejas: { altura: -2, angulo: 6, arco: 4, asim: 9 },
    boca: { curva: 6, ancho: 40, reposo: 0, asim: 8 },
    rubor: 0.1,
  },
};

// Cada expresión del catálogo tiene que saber dibujarse: si falta, el render falla al cargar.
for (const e of catalogos.expressions) {
  if (!EXPRESIONES[e]) throw new Error(`Expresión sin dibujar: ${e}`);
}

export const defExpresion = (e: string | null | undefined) => EXPRESIONES[e ?? "neutral"] ?? EXPRESIONES.neutral;

const OJO_Y = 254;
const OJO_DX = 39;
const OJO_RX = 21;
const OJO_RY = 14.5;

const corazon = (cx: number, cy: number, s: number) =>
  `M ${cx} ${cy + 0.9 * s} C ${cx - 1.6 * s} ${cy - 0.1 * s} ${cx - 0.9 * s} ${cy - 1.2 * s} ${cx} ${cy - 0.45 * s} ` +
  `C ${cx + 0.9 * s} ${cy - 1.2 * s} ${cx + 1.6 * s} ${cy - 0.1 * s} ${cx} ${cy + 0.9 * s} Z`;

const gota = (cx: number, cy: number, s: number) =>
  `M ${cx} ${cy - 1.6 * s} C ${cx + 0.4 * s} ${cy - 0.6 * s} ${cx + s} ${cy} ${cx + s} ${cy + 0.45 * s} ` +
  `A ${s} ${s} 0 0 1 ${cx - s} ${cy + 0.45 * s} C ${cx - s} ${cy} ${cx - 0.4 * s} ${cy - 0.6 * s} ${cx} ${cy - 1.6 * s} Z`;

type PropsOjo = {
  lado: -1 | 1;
  def: DefExpresion;
  colores: Colores;
  genero: "female" | "male";
  apertura: number;
  mirada: number;
  miradaY: number;
  /** Párpado caído extra (0-1). */
  parpado: number;
  /** Ojo más abierto (>1). */
  ojo: number;
  prefijo: string;
};

const Ojo: React.FC<PropsOjo> = ({ lado, def: base, colores, genero, apertura, mirada, miradaY, parpado, ojo, prefijo }) => {
  const def = parpado ? { ...base, parpado: Math.min(0.8, base.parpado + parpado) } : base;
  const cx = 300 + lado * OJO_DX;
  const cy = OJO_Y;
  const rx = OJO_RX;
  const ry = Math.max(0.6, OJO_RY * def.ojo * ojo * apertura);
  const linea = "#2a1a1a";
  const pielOscura = oscurecer(colores.skin, 0.28);
  const clip = `${prefijo}-ojo-${lado}`;
  // Rotación del párpado: lado interior hacia la nariz.
  const rot = -lado * def.inclinacion;
  const cerrado = apertura < 0.25;
  const irisR = def.ojo > 1.15 ? 9.6 : 11;
  const ix = cx + mirada * 5;
  const iy = cy + 1.5 + miradaY * 4.5;
  const enamorado = !!def.corazones;

  return (
    <g>
      <defs>
        <clipPath id={clip}>
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} />
        </clipPath>
      </defs>
      {!cerrado && (
        <g clipPath={`url(#${clip})`}>
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fffdf8" />
          <circle cx={ix} cy={iy} r={irisR} fill={colores.eyes} />
          <circle cx={ix} cy={iy} r={irisR} fill="none" stroke={oscurecer(colores.eyes, 0.45)} strokeWidth={1.6} />
          {enamorado ? (
            <path d={corazon(ix, iy, 6)} fill="#ff2f6d" />
          ) : (
            <circle cx={ix} cy={iy} r={5.3} fill="#160c0c" />
          )}
          <circle cx={ix - 3.2} cy={iy - 3.6} r={enamorado || def.lagrimas ? 3.6 : 2.8} fill="#ffffff" />
          <circle cx={ix + 3.2} cy={iy + 3.2} r={1.4} fill="#ffffff" opacity={0.9} />
          {def.parpado > 0 && (
            <rect
              x={cx - rx - 6}
              y={cy - ry - 8}
              width={rx * 2 + 12}
              height={8 + 2 * ry * def.parpado}
              fill={colores.skin}
              transform={`rotate(${rot} ${cx} ${cy})`}
            />
          )}
          {def.mejilla > 0 && (
            <ellipse cx={cx} cy={cy + ry * (2.15 - def.mejilla)} rx={rx * 1.5} ry={ry} fill={colores.skin} />
          )}
        </g>
      )}
      {/* Línea del párpado superior */}
      <path
        d={`M ${cx - rx - 1} ${cy + (cerrado ? 0 : -1)} Q ${cx} ${cy - ry * 2 - (cerrado ? 0 : 2)} ${cx + rx + 1} ${cy + (cerrado ? 0 : -1)}`}
        fill="none"
        stroke={linea}
        strokeWidth={cerrado ? 4 : 5}
        strokeLinecap="round"
      />
      {!cerrado && def.parpado > 0.15 && (
        <line
          x1={cx - rx + 1}
          x2={cx + rx - 1}
          y1={cy - ry + 2 * ry * def.parpado}
          y2={cy - ry + 2 * ry * def.parpado}
          stroke={linea}
          strokeWidth={3.5}
          strokeLinecap="round"
          transform={`rotate(${rot} ${cx} ${cy})`}
        />
      )}
      {/* Línea inferior */}
      {!cerrado && (
        <path
          d={`M ${cx - rx + 3} ${cy + ry * 0.55} Q ${cx} ${cy + ry * 1.25} ${cx + rx - 3} ${cy + ry * 0.55}`}
          fill="none"
          stroke={pielOscura}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
      )}
      {/* Pestañas */}
      {genero === "female" && (
        <g stroke={linea} strokeWidth={3.2} strokeLinecap="round">
          <line x1={cx + lado * (rx - 2)} y1={cy - ry * 0.55} x2={cx + lado * (rx + 8)} y2={cy - ry * 0.55 - 8} />
          <line x1={cx + lado * (rx - 7)} y1={cy - ry * 0.95} x2={cx + lado * (rx + 1)} y2={cy - ry - 9} />
        </g>
      )}
    </g>
  );
};

const Ceja: React.FC<{ lado: -1 | 1; def: DefExpresion; color: string; extra: number }> = ({ lado, def, color, extra }) => {
  const cx = 300 + lado * OJO_DX;
  const { altura, angulo: anguloBase, arco, asim } = def.cejas;
  // extra > 0 levanta las cejas; < 0 las frunce (bajan y se juntan por dentro).
  const base = 218 + altura - extra + (lado === 1 ? -asim : asim * 0.3);
  const angulo = anguloBase + (extra < 0 ? -extra * 1.2 : 0);
  const interiorX = cx - lado * 19;
  const exteriorX = cx + lado * 24;
  const interiorY = base + angulo * 0.5;
  const exteriorY = base - angulo * 0.3;
  const ctrlY = Math.min(interiorY, exteriorY) - arco;
  return (
    <path
      d={`M ${interiorX} ${interiorY} Q ${cx} ${ctrlY} ${exteriorX} ${exteriorY}`}
      fill="none"
      stroke={color}
      strokeWidth={7.5}
      strokeLinecap="round"
    />
  );
};

const Boca: React.FC<{
  def: DefExpresion;
  habla: number;
  colores: Colores;
  genero: "female" | "male";
  prefijo: string;
}> = ({ def, habla, colores, genero, prefijo }) => {
  const cx = 300;
  const cy = 326;
  const { curva, ancho, reposo, asim, forma } = def.boca;
  const abierta = Math.min(1, Math.max(reposo, habla));
  const labios = genero === "female" ? colores.lips : mezclar(oscurecer(colores.skin, 0.3), colores.lips, 0.35);
  const grosor = genero === "female" ? 5 : 4;
  const interior = "#4a1420";

  if (forma === "o") {
    const rx = (ancho / 2) * (0.8 + 0.25 * habla);
    const ry = 7 + 15 * abierta;
    return (
      <g>
        <ellipse cx={cx} cy={cy + 2} rx={rx} ry={ry} fill={interior} stroke={labios} strokeWidth={grosor} />
        <ellipse cx={cx} cy={cy + 2 + ry * 0.55} rx={rx * 0.6} ry={ry * 0.35} fill="#e46a7d" />
      </g>
    );
  }

  const w = ancho * (1 + 0.08 * habla);
  // `asim` sube la comisura derecha (sonrisa de medio lado).
  const izq = { x: cx - w / 2, y: cy - curva * 0.5 + asim * 0.5 };
  const der = { x: cx + w / 2, y: cy - curva * 0.5 - asim * 0.5 };
  const medioY = cy + curva * 0.5;
  const ctrl = (yMedio: number) => 2 * yMedio - (izq.y + der.y) / 2;

  if (abierta < 0.06) {
    return (
      <path
        d={`M ${izq.x} ${izq.y} Q ${cx} ${ctrl(medioY)} ${der.x} ${der.y}`}
        fill="none"
        stroke={labios}
        strokeWidth={grosor}
        strokeLinecap="round"
      />
    );
  }

  const arribaY = medioY - abierta * 3 - 1;
  const abajoY = medioY + abierta * 26 + 2;
  const d = `M ${izq.x} ${izq.y} Q ${cx} ${ctrl(arribaY)} ${der.x} ${der.y} Q ${cx} ${ctrl(abajoY)} ${izq.x} ${izq.y} Z`;
  const clip = `${prefijo}-boca`;
  return (
    <g>
      <defs>
        <clipPath id={clip}>
          <path d={d} />
        </clipPath>
      </defs>
      <path d={d} fill={interior} />
      <g clipPath={`url(#${clip})`}>
        {abierta > 0.18 && <rect x={cx - w / 2} y={Math.min(arribaY, izq.y) - 12} width={w} height={14 + 3 * abierta} fill="#fbf7f2" />}
        {abierta > 0.35 && <ellipse cx={cx} cy={abajoY + 2} rx={w * 0.3} ry={9 * abierta} fill="#e46a7d" />}
      </g>
      <path d={d} fill="none" stroke={labios} strokeWidth={grosor} strokeLinejoin="round" />
    </g>
  );
};

export type PropsRasgos = {
  colores: Colores;
  genero: "female" | "male";
  /** Animal: hocico claro y nariz de animal en vez de nariz y labios humanos. */
  animal?: boolean;
  expresion: string;
  /** Apertura de la boca por el habla (0-1). */
  habla: number;
  /** Apertura de los ojos (1 abiertos, 0 cerrados: parpadeo). */
  apertura: number;
  /** Hacia dónde mira (-1 izquierda, 1 derecha). */
  mirada: number;
  /** Mirada vertical (-1 arriba, 1 abajo). */
  miradaY?: number;
  /** Cejas levantadas (+) o fruncidas (−). */
  cejas?: number;
  /** Párpado superior caído extra (0-1). */
  parpado?: number;
  /** Ojos más abiertos (>1). */
  ojo?: number;
  /** Segundos, para animar lágrimas. */
  tiempo: number;
  /** Marca roja de una bofetada en la mejilla (0-1). */
  bofetada: number;
  prefijo: string;
};

/** Hocico claro y nariz redondeada de animal (por debajo de la boca, que se dibuja encima). */
const Hocico: React.FC<{ colores: Colores }> = ({ colores }) => {
  const claro = mezclar(colores.skin, "#ffffff", 0.5);
  const nariz = oscurecer(colores.skin, 0.7);
  return (
    <g>
      <ellipse cx={300} cy={314} rx={50} ry={36} fill={claro} />
      <path d="M 280 284 Q 300 278 320 284 Q 318 300 300 306 Q 282 300 280 284 Z" fill={nariz} />
      <ellipse cx={293} cy={287} rx={6} ry={3} fill="#ffffff" opacity={0.55} />
      <path d="M 300 306 L 300 318" stroke={nariz} strokeWidth={3} strokeLinecap="round" />
    </g>
  );
};

export const Rasgos: React.FC<PropsRasgos> = (p) => {
  const def = defExpresion(p.expresion);
  const colorCejas = mezclar(p.colores.hair, "#1a0e08", 0.45);
  const pielOscura = oscurecer(p.colores.skin, 0.25);
  return (
    <g>
      {def.rubor > 0 && (
        <g fill="#ff5d8f" opacity={def.rubor * (p.genero === "male" ? 0.45 : 1)}>
          <ellipse cx={252} cy={298} rx={22} ry={11} />
          <ellipse cx={348} cy={298} rx={22} ry={11} />
        </g>
      )}
      {p.bofetada > 0 && (
        <g opacity={p.bofetada * 0.7} fill="#e8283f">
          <ellipse cx={350} cy={296} rx={30} ry={21} />
          <rect x={330} y={268} width={9} height={30} rx={4} />
          <rect x={343} y={264} width={9} height={30} rx={4} />
          <rect x={356} y={266} width={9} height={30} rx={4} />
        </g>
      )}
      <Ceja lado={-1} def={def} color={colorCejas} extra={p.cejas ?? 0} />
      <Ceja lado={1} def={def} color={colorCejas} extra={p.cejas ?? 0} />
      {([-1, 1] as const).map((lado) => (
        <Ojo
          key={lado}
          lado={lado}
          def={def}
          colores={p.colores}
          genero={p.genero}
          apertura={p.apertura}
          mirada={p.mirada}
          miradaY={p.miradaY ?? 0}
          parpado={p.parpado ?? 0}
          ojo={p.ojo ?? 1}
          prefijo={p.prefijo}
        />
      ))}
      {p.animal ? (
        <Hocico colores={p.colores} />
      ) : (
        <path d="M 297 284 Q 303 298 310 293" fill="none" stroke={pielOscura} strokeWidth={3.5} strokeLinecap="round" />
      )}
      <Boca
        def={def}
        habla={p.habla}
        // Los animales no llevan los labios pintados: boca del color oscuro del hocico.
        colores={p.animal ? { ...p.colores, lips: oscurecer(p.colores.skin, 0.55) } : p.colores}
        genero={p.animal ? "female" : p.genero}
        prefijo={p.prefijo}
      />
      {def.lagrimas && <Lagrimas tiempo={p.tiempo} />}
    </g>
  );
};

const Lagrimas: React.FC<{ tiempo: number }> = ({ tiempo }) => {
  const elementos: React.ReactNode[] = [];
  for (const lado of [-1, 1] as const) {
    const cx = 300 + lado * OJO_DX;
    elementos.push(
      <path
        key={`r${lado}`}
        d={`M ${cx + lado * 8} ${OJO_Y + 10} Q ${cx + lado * 16} ${OJO_Y + 45} ${cx + lado * 12} ${OJO_Y + 82}`}
        fill="none"
        stroke="#9fd8ff"
        strokeWidth={7}
        strokeLinecap="round"
        opacity={0.6}
      />,
    );
    for (let k = 0; k < 2; k++) {
      const fase = (((tiempo + k * 0.65 + (lado > 0 ? 0.3 : 0)) % 1.3) + 1.3) % 1.3 / 1.3;
      elementos.push(
        <path
          key={`g${lado}${k}`}
          d={gota(cx + lado * (12 + fase * 4), OJO_Y + 18 + fase * 95, 6)}
          fill="#bfe6ff"
          stroke="#6fb8e8"
          strokeWidth={1.5}
          opacity={1 - fase * 0.8}
        />,
      );
    }
  }
  return <g>{elementos}</g>;
};

/** Efectos que van por encima del pelo: corazones, marca de enfado, gota de sudor. */
export const ExtrasExpresion: React.FC<{ expresion: string; tiempo: number }> = ({ expresion, tiempo }) => {
  const def = defExpresion(expresion);
  if (def.corazones) {
    const corazones = [
      { x: 175, fase: 0, s: 16 },
      { x: 430, fase: 0.7, s: 20 },
      { x: 395, fase: 1.4, s: 13 },
    ];
    return (
      <g>
        {corazones.map((c, i) => {
          const f = ((tiempo + c.fase) % 2.2) / 2.2;
          return (
            <path
              key={i}
              d={corazon(c.x + Math.sin(f * Math.PI * 2) * 10, 200 - f * 150, c.s * (0.7 + 0.5 * f))}
              fill="#ff3d6e"
              opacity={Math.sin(f * Math.PI) * 0.95}
            />
          );
        })}
      </g>
    );
  }
  if (def.enfado) {
    const s = 1 + 0.12 * Math.sin(tiempo * 9);
    return (
      <g transform={`translate(402 150) scale(${s})`} stroke="#e0263a" strokeWidth={7} fill="none" strokeLinecap="round">
        <path d="M -6 -20 Q -6 -6 -20 -6" />
        <path d="M 6 -20 Q 6 -6 20 -6" />
        <path d="M -6 20 Q -6 6 -20 6" />
        <path d="M 6 20 Q 6 6 20 6" />
      </g>
    );
  }
  if (def.sudor) {
    const y = 175 + ((tiempo * 18) % 30);
    return <path d={gota(398, y, 9)} fill="#bfe6ff" stroke="#5aa9dd" strokeWidth={2} />;
  }
  return null;
};
