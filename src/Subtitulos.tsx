import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, random, spring, useCurrentFrame } from "remotion";
import { esGrito } from "./actuacion";
import { MONTSERRAT } from "./fuentes";
import type { DatosVideo, LineaTiempo, Palabra } from "./tipos";

// Zona segura de TikTok: nada importante en el 20 % inferior (y > 1536) ni pegado a la
// derecha. Los subtítulos van en la franja media-alta, por encima de las cabezas y de la
// columna de botones (que empieza más abajo), centrados con 100 px de margen a cada lado.
export const SUB_IZQ = 100;
export const SUB_ANCHO = 880;
export const SUB_BASE = 935;

type Pagina = { palabras: Palabra[]; start: number; end: number };

const MAX_PALABRAS = 6;
const MAX_CARACTERES = 26;

/** Los gritos van en letra más grande: caben menos por página. */
const MAX_PALABRAS_GRITO = 4;
const MAX_CARACTERES_GRITO = 17;

export const paginar = (linea: LineaTiempo, grito = false): Pagina[] => {
  const maxPalabras = grito ? MAX_PALABRAS_GRITO : MAX_PALABRAS;
  const maxCaracteres = grito ? MAX_CARACTERES_GRITO : MAX_CARACTERES;
  const paginas: Pagina[] = [];
  let actual: Palabra[] = [];
  let chars = 0;
  const cerrar = () => {
    if (actual.length) paginas.push({ palabras: actual, start: actual[0].start, end: actual[actual.length - 1].end });
    actual = [];
    chars = 0;
  };
  for (const w of linea.words) {
    if (actual.length && (actual.length >= maxPalabras || chars + w.text.length > maxCaracteres)) cerrar();
    actual.push(w);
    chars += w.text.length + 1;
    if (/[.!?…]["»”]?$/.test(w.text) && actual.length >= 2) cerrar();
    else if (/[,;:]$/.test(w.text) && actual.length >= 4) cerrar();
  }
  cerrar();
  return paginas;
};

const TEXTO_BASE: React.CSSProperties = {
  fontFamily: MONTSERRAT,
  fontWeight: 800,
  fontSize: 74,
  lineHeight: 1.18,
  color: "#fff",
  WebkitTextStroke: "14px #120008",
  paintOrder: "stroke fill",
  textAlign: "center",
};

export const Subtitulos: React.FC<{ datos: DatosVideo }> = ({ datos }) => {
  const frame = useCurrentFrame();
  const { tiempos } = datos;
  const fps = tiempos.fps;
  const t = frame / fps;

  const lineas = useMemo(
    () =>
      tiempos.lines
        .filter((l) => l.kind !== "hook")
        .map((l) => {
          const original = l.kind === "line" && l.line !== null ? datos.escenas[l.scene]?.lines[l.line]?.text : null;
          const grito = l.speaker !== "narrator" && !!original && esGrito(original);
          return { linea: l, grito, paginas: paginar(l, grito) };
        }),
    [tiempos, datos.escenas],
  );

  if (frame < tiempos.hookEndFrame || frame >= tiempos.finalStartFrame) return null;

  const activa = lineas.find(({ linea }) => t >= linea.start - 0.05 && t <= linea.end + 0.35);
  if (!activa) return null;
  const { linea, paginas, grito } = activa;
  let indice = paginas.findIndex((p, i) => t < (paginas[i + 1]?.start ?? Infinity) - 0.02);
  if (indice < 0) indice = paginas.length - 1;
  const pagina = paginas[indice];
  if (!pagina) return null;

  const inicioPag = Math.round((indice === 0 ? linea.start : pagina.start) * fps);
  const entrada = spring({ frame: frame - inicioPag, fps, config: { damping: 14, stiffness: 220 }, durationInFrames: 8 });
  const personaje = datos.personajes[linea.speaker];
  const salida = interpolate(t, [linea.end + 0.2, linea.end + 0.35], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // Gritos: letra grande en mayúsculas que entra de golpe y tiembla al principio.
  const temblor = grito ? Math.max(0, 1 - (frame - inicioPag) / (0.5 * fps)) : 0;
  const jx = temblor * (random(`sub-x-${frame}`) - 0.5) * 14;
  const jy = temblor * (random(`sub-y-${frame}`) - 0.5) * 10;
  const estiloTexto: React.CSSProperties = grito
    ? {
        ...TEXTO_BASE,
        fontWeight: 900,
        fontSize: 96,
        lineHeight: 1.08,
        textTransform: "uppercase",
        WebkitTextStroke: "18px #5a0012",
        transform: `translate(${jx}px, ${jy}px) rotate(-2deg) scale(${0.7 + 0.3 * entrada})`,
      }
    : { ...TEXTO_BASE, transform: `scale(${0.88 + 0.12 * entrada})` };

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: SUB_IZQ,
          width: SUB_ANCHO,
          bottom: 1920 - SUB_BASE,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 18,
          opacity: salida,
        }}
      >
        {personaje && (
          <div
            style={{
              fontFamily: MONTSERRAT,
              fontWeight: 800,
              fontSize: 44,
              letterSpacing: 2,
              color: "#fff",
              background: personaje.color,
              padding: "8px 30px 10px",
              borderRadius: 40,
              boxShadow: "0 6px 0 rgba(0,0,0,0.35)",
              textTransform: "uppercase",
              transform: `scale(${0.85 + 0.15 * Math.min(1, entrada)})`,
            }}
          >
            {personaje.nombre}
          </div>
        )}
        <div style={estiloTexto}>
          {pagina.palabras.map((w, i) => {
            const suena = t >= w.start - 0.03 && t <= (pagina.palabras[i + 1]?.start ?? w.end + 0.3);
            return (
              <span
                key={i}
                style={{
                  display: "inline-block",
                  margin: grito ? "0 12px" : "0 15px",
                  color: suena ? "#FFE14D" : "#fff",
                  transform: suena ? "scale(1.08)" : undefined,
                }}
              >
                {w.text}
              </span>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
