import React, { useMemo } from "react";
import { MONTSERRAT } from "./fuentes";
import { ObjetoEnMano } from "./Objetos";
import { ExtrasExpresion, Rasgos } from "./Rasgos";
import { partirPersonaje } from "./svg";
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
};

/** Luminancia aproximada (0-1) de un color #rrggbb. */
const luminancia = (hex: string) => {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  if (Number.isNaN(n)) return 0;
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

/** Texto en el pecho de la camiseta (p. ej. el signo), en el color que mejor contrasta con ella. */
const TextoCamiseta: React.FC<{ texto: string; fondo: string }> = ({ texto, fondo }) => {
  const claro = luminancia(fondo) < 0.6;
  const tam = Math.min(54, 250 / (texto.length * 0.72));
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
  return (
    <svg
      viewBox="0 0 600 800"
      width={p.ancho}
      height={(p.ancho * 800) / 600}
      style={{ overflow: "visible", display: "block" }}
    >
      <g dangerouslySetInnerHTML={{ __html: partes.defs + partes.peloDetras + partes.cuerpo }} />
      {p.personaje.camiseta && !p.deEspaldas && <TextoCamiseta texto={p.personaje.camiseta} fondo={colores.outfit} />}
      {p.deEspaldas ? (
        <ellipse cx={300} cy={258} rx={96} ry={116} fill={colores.hair} />
      ) : (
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
      <g dangerouslySetInnerHTML={{ __html: partes.peloDelante }} />
      {!p.deEspaldas && <ExtrasExpresion expresion={p.expresion} tiempo={p.tiempo} />}
      {!p.deEspaldas && p.objeto && (
        <ObjetoEnMano item={p.objeto.item} k={p.objeto.k} lado={p.objeto.lado} tiempo={p.tiempo} piel={colores.skin} />
      )}
    </svg>
  );
};
