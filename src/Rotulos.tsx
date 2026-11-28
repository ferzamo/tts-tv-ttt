import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame } from "remotion";
import { MONTSERRAT, PLAYFAIR } from "./fuentes";
import { SUB_ANCHO, SUB_IZQ } from "./Subtitulos";
import type { DatosVideo } from "./tipos";

/** Primeros segundos: el hook en grande y "Parte X de N". */
export const Portada: React.FC<{ datos: DatosVideo }> = ({ datos }) => {
  const frame = useCurrentFrame();
  const { tiempos } = datos;
  const fps = tiempos.fps;
  const fin = tiempos.hookEndFrame;
  if (frame >= fin + 8) return null;
  const t = frame / fps;
  const hook = tiempos.lines.find((l) => l.kind === "hook");
  const entrada = spring({ frame, fps, config: { damping: 12, stiffness: 160 } });
  const salida = interpolate(frame, [fin, fin + 8], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const palabras = hook?.words.length ? hook.words : datos.hook.split(/\s+/).map((text) => ({ text, start: 0, end: 0 }));

  return (
    <AbsoluteFill style={{ opacity: salida }}>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(25,0,15,0.8) 0%, rgba(25,0,15,0.55) 55%, rgba(25,0,15,0.15) 80%)" }} />
      <div
        style={{
          position: "absolute",
          left: SUB_IZQ,
          width: SUB_ANCHO,
          top: 300,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 26,
          transform: `scale(${0.7 + 0.3 * entrada})`,
          opacity: Math.min(1, entrada * 1.5),
        }}
      >
        <div
          style={{
            fontFamily: MONTSERRAT,
            fontWeight: 900,
            fontSize: 46,
            letterSpacing: 6,
            color: "#fff",
            background: "#E0245E",
            padding: "10px 34px 12px",
            borderRadius: 12,
            boxShadow: "0 8px 0 #7a0a2e",
          }}
        >
          PARTE {datos.parte} DE {datos.totalPartes}
        </div>
        <div style={{ fontFamily: PLAYFAIR, fontWeight: 700, fontStyle: "italic", fontSize: 60, color: "#FFD3E2", textAlign: "center", textShadow: "0 4px 18px rgba(0,0,0,0.8)" }}>
          {datos.titulo}
        </div>
        <div
          style={{
            marginTop: 40,
            fontFamily: MONTSERRAT,
            fontWeight: 900,
            fontSize: 94,
            lineHeight: 1.12,
            textAlign: "center",
            color: "#fff",
            WebkitTextStroke: "16px #120008",
            paintOrder: "stroke fill",
          }}
        >
          {palabras.map((w, i) => {
            const dicha = w.end > 0 && t >= w.start - 0.03;
            return (
              <span key={i} style={{ display: "inline-block", margin: "0 12px", color: dicha ? "#FFE14D" : "#fff" }}>
                {w.text}
              </span>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** "Continuará…" en todas las partes menos la última, que muestra "Fin". */
export const Cierre: React.FC<{ datos: DatosVideo }> = ({ datos }) => {
  const frame = useCurrentFrame();
  const { tiempos } = datos;
  const inicio = tiempos.finalStartFrame;
  if (frame < inicio) return null;
  const f = frame - inicio;
  const entrada = spring({ frame: f, fps: tiempos.fps, config: { damping: 14, stiffness: 120 } });
  const fondo = interpolate(f, [0, 12], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: fondo, background: "radial-gradient(ellipse at 50% 40%, rgba(60,0,25,0.55) 0%, rgba(10,0,5,0.85) 75%)" }} />
      <div
        style={{
          position: "absolute",
          left: SUB_IZQ,
          width: SUB_ANCHO,
          top: 560,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 30,
          opacity: entrada,
          transform: `translateY(${(1 - entrada) * 60}px) scale(${0.85 + 0.15 * entrada})`,
        }}
      >
        <div
          style={{
            fontFamily: PLAYFAIR,
            fontStyle: "italic",
            fontWeight: 800,
            fontSize: datos.esFinal ? 230 : 136,
            color: "#fff",
            textShadow: "0 0 30px rgba(255,60,120,0.9), 0 0 80px rgba(224,36,94,0.7), 0 6px 0 rgba(0,0,0,0.5)",
            textAlign: "center",
            lineHeight: 1.05,
          }}
        >
          {datos.esFinal ? "Fin" : "Continuará…"}
        </div>
        <div style={{ fontFamily: MONTSERRAT, fontWeight: 800, fontSize: 42, letterSpacing: 4, color: "#FFD3E2", textAlign: "center" }}>
          {datos.esFinal ? datos.titulo.toUpperCase() : `PARTE ${datos.parte} DE ${datos.totalPartes}`}
        </div>
      </div>
    </AbsoluteFill>
  );
};
