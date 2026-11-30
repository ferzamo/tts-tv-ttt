// Composiciones auxiliares: fotogramas de prueba para validar los SVG generados
// (scripts/assets.mjs los renderiza con renderStill) y una galería de expresiones
// para afinar los rasgos en `npm run studio`.
import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import catalogos from "./catalogos.json";
import { poseBrazos } from "./brazos";
import { MONTSERRAT } from "./fuentes";
import { Personaje } from "./Personaje";
import { prepararFondo } from "./svg";
import type { DatosPersonaje } from "./tipos";

export type PropsRevisionPersonaje = { personaje: DatosPersonaje | null };
export type PropsRevisionFondo = { svg: string | null };

const Vacio: React.FC<{ texto: string }> = ({ texto }) => (
  <AbsoluteFill style={{ background: "#333", color: "#fff", fontFamily: MONTSERRAT, fontSize: 32, justifyContent: "center", textAlign: "center" }}>
    {texto}
  </AbsoluteFill>
);

/** El personaje con expresión neutra sobre un fondo liso, tal y como saldrá en el vídeo. */
export const RevisionPersonaje: React.FC<PropsRevisionPersonaje> = ({ personaje }) => {
  if (!personaje) return <Vacio texto="Sin personaje" />;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(#d9cfc7, #a99b91)" }}>
      <Personaje
        personaje={personaje}
        expresion="neutral"
        habla={0}
        apertura={1}
        mirada={0}
        tiempo={0}
        bofetada={0}
        deEspaldas={false}
        prefijo="rev"
        ancho={600}
      />
    </AbsoluteFill>
  );
};

export const RevisionFondo: React.FC<PropsRevisionFondo> = ({ svg }) => {
  const html = useMemo(() => (svg ? prepararFondo(svg, "rev") : null), [svg]);
  if (!html) return <Vacio texto="Sin fondo" />;
  return <AbsoluteFill dangerouslySetInnerHTML={{ __html: html }} />;
};

/** Todas las expresiones de un personaje, hablando, para afinar los rasgos. */
export const Galeria: React.FC<PropsRevisionPersonaje> = ({ personaje }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!personaje) return <Vacio texto="Sin personaje" />;
  const t = frame / fps;
  const habla = frame % 30 < 15 ? 0.2 + 0.8 * Math.abs(Math.sin(t * 9)) : 0;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(#e8ddd4, #b9aaa0)", flexDirection: "row", flexWrap: "wrap" }}>
      {catalogos.expressions.map((e) => (
        <div key={e} style={{ width: 600, height: 850, position: "relative" }}>
          <Personaje
            personaje={personaje}
            expresion={e}
            habla={habla}
            apertura={1}
            mirada={0}
            tiempo={t}
            bofetada={0}
            deEspaldas={false}
            prefijo={`gal-${e}`}
            ancho={600}
          />
          <div style={{ position: "absolute", bottom: 10, width: "100%", textAlign: "center", fontFamily: MONTSERRAT, fontWeight: 800, fontSize: 40, color: "#fff", WebkitTextStroke: "8px #000", paintOrder: "stroke fill" }}>
            {e}
          </div>
        </div>
      ))}
    </AbsoluteFill>
  );
};

/**
 * Poses de la revisión de los brazos articulados. Cada recuadro es más alto que el dibujo (las
 * manos pasan de y=800) y el de señalar, más ancho: el brazo estirado sale por la derecha.
 */
export const POSES_REVISION = [
  { tipo: "cover-face", expresion: "crying", ancho: 640 },
  { tipo: "hand-to-mouth", expresion: "surprised", ancho: 640 },
  { tipo: "point", expresion: "angry", ancho: 900 },
  { tipo: "hands-on-hips", expresion: "smug", ancho: 640 },
];
export const ANCHO_REVISION_BRAZOS = POSES_REVISION.reduce((n, p) => n + p.ancho, 0);

/** El personaje con los brazos en varias poses, para comprobar que siguen unidos al moverse. */
export const RevisionBrazos: React.FC<PropsRevisionPersonaje> = ({ personaje }) => {
  if (!personaje) return <Vacio texto="Sin personaje" />;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(#d9cfc7, #a99b91)", flexDirection: "row" }}>
      {POSES_REVISION.map(({ tipo, expresion, ancho }) => (
        <div key={tipo} style={{ width: ancho, height: 900, position: "relative", overflow: "hidden" }}>
          <Personaje
            personaje={{ ...personaje, brazos: true }}
            expresion={expresion}
            habla={0}
            apertura={1}
            mirada={tipo === "point" ? 1 : 0}
            tiempo={0}
            bofetada={0}
            deEspaldas={false}
            prefijo={`brazos-${tipo}`}
            ancho={600}
            pose={poseBrazos({ gesto: { tipo, p: 1, dir: 1 }, tiempo: 0 })}
            caraTapada={tipo === "cover-face"}
          />
        </div>
      ))}
    </AbsoluteFill>
  );
};
