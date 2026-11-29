import React, { useMemo } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import {
  ALTO,
  CAMARA_LENTA,
  FONDO_ANCHO,
  aperturaHabla,
  apertura,
  aplicarAfin,
  camara,
  colocar,
  cssAfin,
  estadoPersonaje,
  golpesEscena,
  sujetar,
  suave,
  suaveIO,
  zoomEn,
  type Afin,
  type EstadoPersonaje,
} from "./animacion";
import {
  accionesLinea,
  actuacionAutomatica,
  cambiosExpresion,
  eventosLinea,
  expresionEn,
  golpesLinea,
  gritos,
  lineaTensa,
  masCercano,
  nivelTension,
  objetoEn,
  reacciones,
} from "./actuacion";
import { LineasImpacto, Puerta, TRANSICION, transicionDe } from "./Efectos";
import { Personaje } from "./Personaje";
import { prepararFondo } from "./svg";
import type { DatosVideo } from "./tipos";

export { TRANSICION };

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

/** Altura en pantalla de la cara en un plano de reacción. */
const REACCION_Y = 1240;

const LIMITAR = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const BARRIDO = 11;

/** Cómo se ve la escena al entrar (`frame` desde su inicio) y al salir (`fuera`: fotogramas desde su final). */
const efectoTransicion = (entrada: string, salida: string | null, frame: number, fuera: number) => {
  let contenido = 1;
  let negro = 0;
  let blanco = 0;
  let x = 0;
  let desenfoque = 0;
  switch (entrada) {
    case "fade":
      contenido = interpolate(frame, [0, 9], [0, 1], LIMITAR);
      break;
    case "black":
      negro = interpolate(frame, [0, 6], [0, 1], LIMITAR);
      contenido = interpolate(frame, [7, 17], [0, 1], LIMITAR);
      break;
    case "flash":
      contenido = interpolate(frame, [0, 3], [0, 1], LIMITAR);
      blanco = interpolate(frame, [0, 2, 13], [0, 0.95, 0], LIMITAR);
      break;
    case "swipe": {
      const p = suaveIO(frame / BARRIDO);
      x = 1080 * (1 - p);
      desenfoque = frame < BARRIDO ? 8 * Math.sin(Math.PI * p) : 0;
      break;
    }
  }
  if (salida === "swipe" && fuera >= 0) {
    const p = suaveIO(fuera / BARRIDO);
    x = -1080 * p;
    desenfoque = 8 * Math.sin(Math.PI * p);
  }
  return { contenido, negro, blanco, x, desenfoque };
};

/** Zoom lento (0-1) mientras un personaje dice una línea dramática, que se suelta al acabar. */
const empuje = (t: number, inicio: number, fin: number) => {
  if (t < inicio) return 0;
  if (t <= fin) return suaveIO((t - inicio) / Math.max(0.5, fin - inicio));
  return 1 - suave((t - fin) / 0.5);
};

/** Acercamiento de cámara en el impacto de una bofetada (lento mientras dura la cámara lenta). */
const golpeDeCamara = (k: number) => {
  if (k < 0) return 0;
  if (k < 0.05) return 0.08 * (k / 0.05);
  if (k < CAMARA_LENTA) return 0.08 + 0.05 * ((k - 0.05) / (CAMARA_LENTA - 0.05));
  return 0.13 * (1 - suave((k - CAMARA_LENTA) / 0.5));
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
  const listaReacciones = useMemo(() => reacciones(ctx), [ctx]);
  const golpes = useMemo(() => [...golpesEscena(ctx), ...golpesLinea(ctx)], [ctx]);
  const listaGritos = useMemo(() => gritos(ctx), [ctx]);
  const tensas = useMemo(() => lineas.filter((l) => lineaTensa(ctx, l, cambios)), [ctx, lineas, cambios]);
  const entrada = transicionDe(datos.escenas, indice);
  const salida = indice + 1 < datos.escenas.length ? transicionDe(datos.escenas, indice + 1) : null;

  const hablando = lineas.find((l) => l.kind === "line" && t >= l.start && t <= l.end && l.speaker !== "narrator");

  // 1. Estado de cada personaje en este instante.
  const estados: Record<string, EstadoPersonaje> = {};
  for (const c of escena.characters) {
    if (!datos.personajes[c.id]) continue;
    const e = estadoPersonaje(ctx, c, t);
    accionesLinea(ctx, c, t, e);
    actuacionAutomatica(ctx, c, t, e, cambios[c.id]);
    estados[c.id] = e;
  }
  /** Centro de la cara de un personaje en coordenadas de la escena. */
  const cara = (id: string) => ({ x: pos[id].x + (estados[id]?.dx ?? 0), y: pos[id].caraY + (estados[id]?.dy ?? 0) });

  // 2. Cámara: la de la escena, el zoom lento en las líneas dramáticas, el plano de reacción
  //    y el golpe de cámara de las bofetadas, encadenados.
  const cam = camara(ctx, t);
  let afin: Afin = cam.afin;
  let vineta = cam.vineta;
  if (escena.camera !== "dramatic-zoom") {
    for (const l of tensas) {
      const w = empuje(t, l.start, l.end);
      if (w <= 0 || !estados[l.speaker]) continue;
      const P = aplicarAfin(afin, cara(l.speaker));
      afin = zoomEn(afin, 1 + 0.07 * w, P);
    }
  }
  const reaccion = [...listaReacciones].reverse().find((r) => t >= r.t0 && t <= r.t1 + 0.3 && estados[r.quien]);
  if (reaccion) {
    const entra = Easing.out(Easing.back(1.3))(sujetar((t - reaccion.t0) / 0.2));
    const w = entra * (1 - suaveIO((t - reaccion.t1) / 0.3));
    const P = aplicarAfin(afin, cara(reaccion.quien));
    // La cara queda por debajo de los subtítulos y por encima de la zona de botones de TikTok.
    const extra = Math.max(1, 1.75 / afin.s);
    afin = zoomEn(afin, 1 + (extra - 1) * w, P, { x: P.x + (540 - P.x) * w, y: P.y + (REACCION_Y - P.y) * w });
    vineta = Math.max(vineta, 0.4 * sujetar(w));
  }
  let impacto: { k: number; centro: { x: number; y: number } } | null = null;
  for (const g of golpes) {
    const k = t - g.t;
    const z = golpeDeCamara(k);
    if (z <= 0 || !estados[g.objetivo]) continue;
    const P = aplicarAfin(afin, cara(g.objetivo));
    afin = zoomEn(afin, 1 + z, P);
    if (k <= CAMARA_LENTA + 0.15) impacto = { k, centro: aplicarAfin(afin, cara(g.objetivo)) };
  }
  const golpe = golpes.map((g) => t - g.t).find((k) => k >= 0 && k < 0.35);
  const sacudida = golpe !== undefined ? Math.sin(golpe * 90) * 14 * (1 - golpe / 0.35) : 0;
  const destello = golpe !== undefined ? interpolate(golpe, [0, 0.05, 0.25], [0, 0.75, 0], LIMITAR) : 0;
  const camaraLenta = impacto ? sujetar(impacto.k / 0.05) * (1 - suave((impacto.k - CAMARA_LENTA) / 0.15)) : 0;

  // Gritos: líneas de impacto alrededor de quien grita al empezar.
  const grito = listaGritos.find((l) => t >= l.start && t <= l.start + 0.7 && estados[l.speaker]);
  const intensidadGrito = grito ? sujetar((t - grito.start) / 0.08) * (1 - suave((t - grito.start - 0.35) / 0.35)) : 0;
  const tension = nivelTension(ctx, cambios, golpes, t);

  // 3. Personajes, de atrás hacia delante.
  const personajes = escena.characters
    .map((c, orden) => {
      const datosP = datos.personajes[c.id];
      const e = estados[c.id];
      if (!datosP || !e) return null;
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
      const delante = p.depth === "front";
      const filtros: string[] = [];
      if (p.depth === "back") filtros.push("blur(1.6px) brightness(0.86) saturate(0.85)");
      if (delante) filtros.push("blur(3px) brightness(0.9)");
      if (e.silueta > 0) {
        filtros.push(`brightness(${1 - 0.93 * e.silueta})`);
        filtros.push(`drop-shadow(0 0 ${26 * e.silueta}px rgba(255, 236, 190, ${0.95 * e.silueta}))`);
      }
      const capa = p.depth === "back" ? -10 : delante ? 10 : 0;
      const z = capa + (c.position === "center" ? 0 : 1) + (e.encima ? 2 : 0);
      return {
        z,
        orden,
        puerta:
          e.puerta > 0 ? (
            <Puerta key={`puerta-${c.id}`} x={p.x + e.dx} baseY={p.baseY} ancho={ancho} alto={alto} abierta={e.puerta} />
          ) : null,
        nodo: (
          <div
            key={c.id}
            style={{
              position: "absolute",
              left: p.x - ancho / 2 + e.dx,
              top: p.baseY - alto + e.dy,
              width: ancho,
              height: alto,
              opacity: e.visible,
              filter: filtros.length ? filtros.join(" ") : undefined,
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
              miradaY={e.miradaY ?? 0}
              cejas={e.cejas}
              parpado={e.parpado}
              ojo={e.ojo}
              tiempo={t}
              bofetada={e.bofetada}
              // En primer plano se le ve de espaldas: plano por encima del hombro.
              deEspaldas={e.deEspaldas || delante}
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

  const tr = efectoTransicion(entrada, salida, frame, frame - tramo.frames);

  return (
    <AbsoluteFill
      style={{
        transform: tr.x ? `translateX(${tr.x}px)` : undefined,
        filter: tr.desenfoque > 0.2 ? `blur(${tr.desenfoque}px)` : undefined,
      }}
    >
      {tr.negro > 0 && <AbsoluteFill style={{ backgroundColor: "#000", opacity: tr.negro }} />}
      <AbsoluteFill style={{ opacity: tr.contenido, overflow: "hidden", backgroundColor: "#120610" }}>
        <AbsoluteFill
          style={{
            transformOrigin: "0 0",
            transform: `translateX(${sacudida}px) ${cssAfin(afin)}`,
            filter: camaraLenta > 0 ? `contrast(${1 + 0.15 * camaraLenta}) saturate(${1 + 0.35 * camaraLenta})` : undefined,
          }}
        >
          <Fondo svg={datos.fondos[escena.background]} prefijo={`f${indice}`} x={cam.fondoX} />
          {/* Luz ambiente para separar a los personajes del fondo */}
          <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(20,5,15,0.35) 100%)" }} />
          {personajes.map((p) => p.puerta)}
          {personajes.map((p) => p.nodo)}
        </AbsoluteFill>
        <AbsoluteFill
          style={{
            background: "radial-gradient(ellipse at 50% 55%, rgba(0,0,0,0) 55%, rgba(10,0,8,0.55) 100%)",
          }}
        />
        {vineta > 0 && (
          <AbsoluteFill
            style={{
              opacity: vineta,
              background: "radial-gradient(ellipse at 50% 56%, rgba(0,0,0,0) 30%, rgba(70,0,20,0.85) 100%)",
            }}
          />
        )}
        {tension > 0.02 && (
          <AbsoluteFill
            style={{
              opacity: tension,
              background: "radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 42%, rgba(150,0,25,0.55) 78%, rgba(110,0,15,0.85) 100%)",
            }}
          />
        )}
        {impacto && (
          <LineasImpacto cx={impacto.centro.x} cy={impacto.centro.y} intensidad={camaraLenta} frame={frame} />
        )}
        {grito && intensidadGrito > 0 && (
          <LineasImpacto
            cx={aplicarAfin(afin, cara(grito.speaker)).x}
            cy={aplicarAfin(afin, cara(grito.speaker)).y}
            intensidad={0.75 * intensidadGrito}
            frame={frame}
          />
        )}
        {destello > 0 && <AbsoluteFill style={{ backgroundColor: "#fff", opacity: destello }} />}
      </AbsoluteFill>
      {tr.blanco > 0 && <AbsoluteFill style={{ backgroundColor: "#fff", opacity: tr.blanco }} />}
    </AbsoluteFill>
  );
};
