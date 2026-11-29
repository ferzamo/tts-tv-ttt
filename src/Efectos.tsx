// Efectos de la escena: líneas de impacto (bofetadas y gritos), la puerta de luz de las
// apariciones y la elección de la transición entre escenas.
import React from "react";
import { random } from "remotion";
import catalogos from "./catalogos.json";
import type { Escena } from "./tipos";

/** Líneas de velocidad radiales, estilo manga, que convergen en un punto de la pantalla. */
export const LineasImpacto: React.FC<{ cx: number; cy: number; intensidad: number; frame: number; color?: string }> = ({
  cx,
  cy,
  intensidad,
  frame,
  color = "#ffffff",
}) => {
  if (intensidad <= 0.01) return null;
  // Cambian cada 2 fotogramas para que vibren.
  const semilla = Math.floor(frame / 2);
  const lineas: string[] = [];
  const N = 44;
  for (let i = 0; i < N; i++) {
    const ang = ((i + random(`li-a-${semilla}-${i}`) * 0.8) / N) * Math.PI * 2;
    const ancho = 0.008 + random(`li-w-${semilla}-${i}`) * 0.022;
    const dentro = 420 + random(`li-r-${semilla}-${i}`) * 260;
    const fuera = 2400;
    const p = (r: number, a: number) => `${cx + Math.cos(a) * r} ${cy + Math.sin(a) * r}`;
    lineas.push(`M ${p(dentro, ang)} L ${p(fuera, ang - ancho)} L ${p(fuera, ang + ancho)} Z`);
  }
  return (
    <svg
      width={1080}
      height={1920}
      viewBox="0 0 1080 1920"
      style={{ position: "absolute", left: 0, top: 0, opacity: Math.min(1, intensidad) }}
    >
      <path d={lineas.join(" ")} fill={color} opacity={0.85} />
    </svg>
  );
};

/** Puerta de luz que se abre detrás de quien aparece (appear). Coordenadas del mundo de la escena. */
export const Puerta: React.FC<{ x: number; baseY: number; ancho: number; alto: number; abierta: number }> = ({
  x,
  baseY,
  ancho,
  alto,
  abierta,
}) => {
  if (abierta <= 0.01) return null;
  const w = ancho * 0.62;
  const h = alto * 1.02;
  const marco = 16;
  return (
    <div style={{ position: "absolute", left: x - w / 2, top: baseY - h, width: w, height: h, opacity: Math.min(1, abierta * 1.4) }}>
      {/* Marco */}
      <div style={{ position: "absolute", inset: -marco, background: "#2a1810", borderRadius: "10px 10px 0 0" }} />
      {/* Luz que entra: se abre desde la bisagra */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformOrigin: "0 50%",
          transform: `scaleX(${abierta})`,
          background: "linear-gradient(180deg, #fffdf2 0%, #ffeec2 60%, #ffd98a 100%)",
          boxShadow: `0 0 ${160 * abierta}px ${70 * abierta}px rgba(255, 232, 170, ${0.75 * abierta})`,
        }}
      />
      {/* Hoja de la puerta, girando hacia dentro */}
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: w * (1 - abierta) + 6,
          background: "linear-gradient(90deg, #4a2c1c, #5e3a26)",
          borderRight: "4px solid #2a1810",
        }}
      />
    </div>
  );
};

// ───────────────────────── Transiciones ─────────────────────────

export const TRANSICIONES = new Set(catalogos.transitions);

/** Fotogramas que se solapan dos escenas (la saliente sigue dibujándose debajo). */
export const TRANSICION = 12;

const SALTO_DE_TIEMPO =
  /^(esa (misma )?(noche|tarde|mañana)|al d[ií]a siguiente|a la mañana siguiente|al amanecer|(horas|d[ií]as|semanas|meses|a[nñ]os|tiempo) despu[eé]s|pasaron|m[aá]s tarde|una semana|un mes|un a[nñ]o)/i;

/** Cómo se entra en la escena i: la que dice el guion o, si no dice nada, una según lo que pasa. */
export const transicionDe = (escenas: Escena[], i: number): string => {
  if (i === 0) return "cut";
  const e = escenas[i];
  if (e.transition && TRANSICIONES.has(e.transition)) return e.transition;
  const primera = e.lines[0];
  const texto = (primera?.text ?? "").replace(/\[[^\]]*\]/g, "").trim();
  if (primera?.speaker === "narrator" && SALTO_DE_TIEMPO.test(texto)) return "black";
  if (e.camera === "dramatic-zoom" || e.characters.some((c) => c.action === "slap") || e.lines.some((l) => l.action?.action === "slap")) {
    return "flash";
  }
  if (e.background !== escenas[i - 1].background) return "swipe";
  return "fade";
};
