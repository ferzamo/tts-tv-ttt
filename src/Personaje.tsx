import React, { useMemo } from "react";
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
      {p.deEspaldas ? (
        <ellipse cx={300} cy={258} rx={96} ry={116} fill={colores.hair} />
      ) : (
        <Rasgos
          colores={colores}
          genero={genero}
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
