import React, { useMemo } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import {
  ALTO,
  BASE_Y,
  FONDO_ANCHO,
  aperturaHabla,
  apertura,
  camara,
  colocar,
  estadoPersonaje,
  golpesEscena,
} from "./animacion";
import {
  accionesLinea,
  actuacionAutomatica,
  cambiosExpresion,
  eventosLinea,
  expresionEn,
  golpesLinea,
  masCercano,
  objetoEn,
} from "./actuacion";
import { Personaje } from "./Personaje";
import { prepararFondo } from "./svg";
import type { DatosVideo } from "./tipos";

export const FUNDIDO = 9;

const Fondo: React.FC<{ svg: string | undefined; prefijo: string; x: number }> = ({ svg, prefijo, x }) => {
  const html = useMemo(() => (svg ? prepararFondo(svg, prefijo) : null), [svg, prefijo]);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: 0,
        width: FONDO_ANCHO,
        height: ALTO,
        background: "linear-gradient(#3a1530, #120610)",
      }}
      dangerouslySetInnerHTML={html ? { __html: html } : undefined}
    />
  );
};

export const EscenaVideo: React.FC<{ datos: DatosVideo; indice: number }> = ({ datos, indice }) => {
  const frame = useCurrentFrame();
  const { tiempos } = datos;
  const fps = tiempos.fps;
  const escena = datos.escenas[indice];
  const tramo = tiempos.scenes[indice];
  const ts = tramo.start / fps;
  const te = (tramo.start + tramo.frames) / fps;
  const t = ts + frame / fps;

  const lineas = useMemo(() => tiempos.lines.filter((l) => l.scene === indice), [tiempos, indice]);
  const pos = useMemo(() => colocar(escena), [escena]);
  const ctx = useMemo(() => {
    const base = { escena, ts, te, lineas, pos };
    return { ...base, eventos: eventosLinea(base) };
  }, [escena, ts, te, lineas, pos]);
  const cambios = useMemo(
    () => Object.fromEntries(escena.characters.map((c) => [c.id, cambiosExpresion(ctx, c)])),
    [escena, ctx],
  );

  const cam = camara(ctx, t);
  const golpes = [...golpesEscena(ctx), ...golpesLinea(ctx)];
  const golpe = golpes.map((g) => t - g).find((k) => k >= 0 && k < 0.35);
  const sacudida = golpe !== undefined ? Math.sin(golpe * 90) * 14 * (1 - golpe / 0.35) : 0;
  const destello = golpe !== undefined ? interpolate(golpe, [0, 0.05, 0.25], [0, 0.75, 0], { extrapolateRight: "clamp" }) : 0;

  const hablando = lineas.find((l) => l.kind === "line" && t >= l.start && t <= l.end && l.speaker !== "narrator");

  const personajes = escena.characters
    .map((c, orden) => {
      const datosP = datos.personajes[c.id];
      if (!datosP) return null;
      const e = estadoPersonaje(ctx, c, t);
      accionesLinea(ctx, c, t, e);
      actuacionAutomatica(ctx, c, t, e, cambios[c.id]);
      const p = pos[c.id];
      const ancho = 600 * p.escala;
      const alto = 800 * p.escala;
      const suyas = lineas.filter((l) => l.speaker === c.id);
      const habla = aperturaHabla(t, suyas);
      let mirada = 0;
      if (!(hablando?.speaker === c.id)) {
        const otroX = hablando && pos[hablando.speaker] ? pos[hablando.speaker].x : null;
        if (otroX !== null) mirada = Math.sign(otroX - p.x);
        else if (escena.characters.length > 1) mirada = p.x < 540 ? 1 : p.x > 540 ? -1 : 0;
      }
      if (e.mirada !== null) mirada = e.mirada;
      const objeto = objetoEn(ctx, c.id, t);
      const otro = masCercano(ctx, c.id);
      const ladoObjeto = otro ? Math.sign(pos[otro].x - p.x) || 1 : p.x > 540 ? -1 : 1;
      const z = (c.position === "center" ? 0 : 1) + (e.encima ? 2 : 0);
      return {
        z,
        orden,
        nodo: (
          <div
            key={c.id}
            style={{
              position: "absolute",
              left: p.x - ancho / 2 + e.dx,
              top: BASE_Y - alto + e.dy,
              width: ancho,
              height: alto,
              transformOrigin: "50% 100%",
              transform: `rotate(${e.rot}deg) scale(${e.escala * e.aplastar * e.volteo}, ${e.escala * e.estirar})`,
            }}
          >
            <Personaje
              personaje={datosP}
              expresion={e.expresion ?? expresionEn(cambios[c.id], t)}
              habla={habla}
              apertura={e.ojos ?? apertura(t, c.id)}
              mirada={mirada}
              tiempo={t}
              bofetada={e.bofetada}
              deEspaldas={e.deEspaldas}
              prefijo={`e${indice}-${c.id}`}
              ancho={ancho}
              objeto={objeto ? { item: objeto.item, k: t - objeto.desde, lado: ladoObjeto } : null}
            />
          </div>
        ),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.z - b.z || a.orden - b.orden);

  const opacidad = indice === 0 ? 1 : interpolate(frame, [0, FUNDIDO], [0, 1], { extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ opacity: opacidad, overflow: "hidden", backgroundColor: "#120610" }}>
      <AbsoluteFill style={{ transformOrigin: "0 0", transform: `translateX(${sacudida}px) ${cam.transform}` }}>
        <Fondo svg={datos.fondos[escena.background]} prefijo={`f${indice}`} x={cam.fondoX} />
        {/* Luz ambiente para separar a los personajes del fondo */}
        <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(20,5,15,0.35) 100%)" }} />
        {personajes.map((p) => p.nodo)}
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          background: "radial-gradient(ellipse at 50% 55%, rgba(0,0,0,0) 55%, rgba(10,0,8,0.55) 100%)",
        }}
      />
      {cam.vineta > 0 && (
        <AbsoluteFill
          style={{
            opacity: cam.vineta,
            background: "radial-gradient(ellipse at 50% 56%, rgba(0,0,0,0) 30%, rgba(70,0,20,0.85) 100%)",
          }}
        />
      )}
      {destello > 0 && <AbsoluteFill style={{ backgroundColor: "#fff", opacity: destello }} />}
    </AbsoluteFill>
  );
};

