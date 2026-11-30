import React, { useMemo } from "react";
import { ARTICULACIONES, REPOSO, transformarTramo, type Lado, type Pose, type PoseBrazo } from "./brazos";
import { MONTSERRAT } from "./fuentes";
import { ObjetoEnMano } from "./Objetos";
import { ExtrasExpresion, Rasgos } from "./Rasgos";
import { colorDeEspalda, deEspaldas, partirPersonaje, type BrazoSvg } from "./svg";
import type { DatosPersonaje } from "./tipos";

export type PropsPersonaje = {
  personaje: DatosPersonaje;
  expresion: string;
  habla: number;
  apertura: number;
  mirada: number;
  tiempo: number;
  bofetada: number;
  /** De espaldas: se tapa la cara con el pelo y no se ven rasgos. */
  deEspaldas: boolean;
  /** Prefijo único para los ids (dos copias del mismo personaje no pueden compartirlo). */
  prefijo: string;
  ancho: number;
  /** Ojos y cejas (ver Rasgos). */
  miradaY?: number;
  cejas?: number;
  parpado?: number;
  ojo?: number;
  /** Objeto que sostiene: cuál, segundos desde que lo sacó y hacia qué lado lo enseña. */
  objeto?: { item: string; k: number; lado: number } | null;
  /** Pose de los brazos articulados (src/brazos.ts); sin ella, o si no los tiene, en reposo. */
  pose?: Pose | null;
  /** Se tapa la cara con las manos: no se dibujan lágrimas ni símbolos encima. */
  caraTapada?: boolean;
};

/** Un brazo: el tramo hombro→codo y el codo→muñeca (con la mano) van cada uno a su sitio de la pose. */
const Brazo: React.FC<{ svg: BrazoSvg; lado: Lado; pose: PoseBrazo }> = ({ svg, lado, pose }) => {
  const j = ARTICULACIONES[lado];
  return (
    <g>
      <g transform={transformarTramo(j.hombro, j.codo, j.hombro, pose.codo)} dangerouslySetInnerHTML={{ __html: svg.brazo }} />
      <g transform={transformarTramo(j.codo, j.muneca, pose.codo, pose.muneca)} dangerouslySetInnerHTML={{ __html: svg.antebrazo }} />
    </g>
  );
};

/** Luminancia aproximada (0-1) de un color #rrggbb. */
const luminancia = (hex: string) => {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  if (Number.isNaN(n)) return 0;
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

/**
 * Texto en el pecho de la camiseta (p. ej. el signo), en el color que mejor contrasta con ella.
 * Con brazos aparte, las mangas tapan los lados del pecho: el texto cabe en unos 220 px (x 190-410).
 */
const TextoCamiseta: React.FC<{ texto: string; fondo: string; conBrazos: boolean }> = ({ texto, fondo, conBrazos }) => {
  const claro = luminancia(fondo) < 0.6;
  const n = texto.length;
  const tam = conBrazos ? Math.min(54, (220 - 2 * n) / (0.74 * n)) : Math.min(54, 250 / (n * 0.72));
  return (
    <text
      x={300}
      y={600}
      textAnchor="middle"
      dominantBaseline="middle"
      fontFamily={MONTSERRAT}
      fontWeight={900}
      fontSize={tam}
      letterSpacing={2}
      fill={claro ? "#ffffff" : "#1c1418"}
      stroke={claro ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.3)"}
      strokeWidth={2}
      paintOrder="stroke fill"
    >
      {texto}
    </text>
  );
};

export const Personaje: React.FC<PropsPersonaje> = (p) => {
  const partes = useMemo(() => partirPersonaje(p.personaje.svg, p.prefijo), [p.personaje.svg, p.prefijo]);
  const { colores, genero } = p.personaje;
  // De espaldas: el cuerpo y los brazos sin los detalles de delante, con la ropa de un color.
  const espalda = useMemo(() => {
    if (!p.deEspaldas) return null;
    const ropa = colorDeEspalda(partes.cuerpo, colores.skin, colores.outfit);
    const brazo = (b?: BrazoSvg) =>
      b && { brazo: deEspaldas(b.brazo, colores.skin, ropa), antebrazo: deEspaldas(b.antebrazo, colores.skin, ropa) };
    return {
      cuerpo: deEspaldas(partes.cuerpo, colores.skin, ropa),
      brazos: { izq: brazo(partes.brazos.izq), der: brazo(partes.brazos.der) },
    };
  }, [p.deEspaldas, partes, colores.skin, colores.outfit]);
  return (
    <svg
      viewBox="0 0 600 800"
      width={p.ancho}
      height={(p.ancho * 800) / 600}
      style={{ overflow: "visible", display: "block" }}
    >
      {/* De espaldas: la espalda (el cuerpo sin los detalles de delante) y, encima, el pelo de detrás. */}
      <g dangerouslySetInnerHTML={{ __html: partes.defs + (espalda ? espalda.cuerpo : partes.peloDetras + partes.cuerpo) }} />
      {p.personaje.camiseta && !p.deEspaldas && (
        <TextoCamiseta
          texto={p.personaje.camiseta}
          fondo={colores.outfit}
          conBrazos={Boolean(partes.brazos.izq || partes.brazos.der)}
        />
      )}
      {!p.deEspaldas && (
        <Rasgos
          colores={colores}
          genero={genero}
          animal={p.personaje.animal}
          expresion={p.expresion}
          habla={p.habla}
          apertura={p.apertura}
          mirada={p.mirada}
          miradaY={p.miradaY}
          cejas={p.cejas}
          parpado={p.parpado}
          ojo={p.ojo}
          tiempo={p.tiempo}
          bofetada={p.bofetada}
          prefijo={p.prefijo}
        />
      )}
      {/* Los brazos van sobre la cara (para taparla) y bajo el pelo de delante. De espaldas, en reposo. */}
      {(["izq", "der"] as const).map((lado) => {
        const svg = (espalda ? espalda.brazos : partes.brazos)[lado];
        if (!svg) return null;
        const pose = (p.personaje.brazos && !p.deEspaldas && p.pose) || REPOSO;
        return <Brazo key={lado} svg={svg} lado={lado} pose={pose[lado]} />;
      })}
      {p.deEspaldas ? (
        <>
          <g dangerouslySetInnerHTML={{ __html: partes.peloDetras }} />
          {/* La nuca: la cabeza cubierta de pelo (el flequillo y los mechones de delante no se ven). */}
          <ellipse cx={300} cy={258} rx={96} ry={116} fill={colores.hair} />
        </>
      ) : (
        <g dangerouslySetInnerHTML={{ __html: partes.peloDelante }} />
      )}
      {!p.deEspaldas && !p.caraTapada && <ExtrasExpresion expresion={p.expresion} tiempo={p.tiempo} />}
      {!p.deEspaldas && p.objeto && (
        <ObjetoEnMano
          item={p.objeto.item}
          k={p.objeto.k}
          lado={p.objeto.lado}
          tiempo={p.tiempo}
          piel={colores.skin}
          // Con brazos articulados lo sujetan sus propias manos.
          sinManos={!!p.personaje.brazos}
        />
      )}
    </svg>
  );
};
