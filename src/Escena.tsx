import React, { useMemo } from "react";
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from "remotion";
import {
  ALTO,
  CAMARA_LENTA,
  FONDO_ANCHO,
  PRIMER_PLANO_Y,
  aperturaHabla,
  apertura,
  aplicarAfin,
  camara,
  centroCara,
  cssAfin,
  encuadrePrimerPlano,
  estadoPersonaje,
  golpesEscena,
  mezclarAfin,
  paralaje,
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
import { ObjetoDetalle, posicionObjeto } from "./Objetos";
import { poseBrazos } from "./brazos";
import { Personaje } from "./Personaje";
import { acercamientoLento, planoEn, planosEscena, type EstadoEn } from "./planos";
import { contextoEscena } from "./contexto";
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
  const t = ts + frame / fps;

  const ctx = useMemo(() => contextoEscena(datos, indice), [datos, indice]);
  const { lineas, pos } = ctx;
  const cambios = useMemo(
    () => Object.fromEntries(escena.characters.map((c) => [c.id, cambiosExpresion(ctx, c)])),
    [escena, ctx],
  );
  const golpes = useMemo(() => [...golpesEscena(ctx), ...golpesLinea(ctx)], [ctx]);
  /** Estado de un personaje en cualquier instante (todo es función del tiempo). */
  const estadoEn = useMemo<EstadoEn>(
    () => (id, tt) => {
      const c = escena.characters.find((x) => x.id === id);
      if (!c || !datos.personajes[id]) return null;
      const e = estadoPersonaje(ctx, c, tt);
      accionesLinea(ctx, c, tt, e);
      actuacionAutomatica(ctx, c, tt, e, cambios[id]);
      return e;
    },
    [escena, ctx, cambios, datos.personajes],
  );
  // Cada plano de reacción, con su encuadre fijado al empezar.
  const listaReacciones = useMemo(
    () =>
      reacciones(ctx).flatMap((r) => {
        const e = estadoEn(r.quien, r.t0 + 0.05);
        if (!e) return [];
        return [{ ...r, encuadre: encuadrePrimerPlano(centroCara(pos[r.quien], e), pos[r.quien].escala) }];
      }),
    [ctx, estadoEn, pos],
  );
  const planos = useMemo(() => planosEscena(ctx, estadoEn, golpes, listaReacciones), [ctx, estadoEn, golpes, listaReacciones]);
  const listaGritos = useMemo(() => gritos(ctx), [ctx]);
  const tensas = useMemo(() => lineas.filter((l) => lineaTensa(ctx, l, cambios)), [ctx, lineas, cambios]);
  const entrada = transicionDe(datos.escenas, indice);
  const salida = indice + 1 < datos.escenas.length ? transicionDe(datos.escenas, indice + 1) : null;

  const hablando = lineas.find((l) => l.kind === "line" && t >= l.start && t <= l.end && l.speaker !== "narrator");

  // 1. Estado de cada personaje en este instante.
  const estados: Record<string, EstadoPersonaje> = {};
  for (const c of escena.characters) {
    const e = estadoEn(c.id, t);
    if (e) estados[c.id] = e;
  }
  /** Centro de la cara de un personaje en coordenadas de la escena. */
  const cara = (id: string) => (estados[id] ? centroCara(pos[id], estados[id]) : { x: pos[id].x, y: pos[id].caraY });
  /**
   * En los primeros planos la cámara está quieta, pero si la cara se sale de una zona alrededor de
   * su sitio (se inclina, retrocede, cae de rodillas) la acompaña. La respiración y los respingos
   * quedan dentro de la zona: se ven moverse a ellos, no a la cámara.
   */
  const acompanar = (a: Afin, id: string, centro: { x: number; y: number }, fuerza = 1): Afin => {
    if (!estados[id] || fuerza <= 0) return a;
    const P = aplicarAfin(a, cara(id));
    const fuera = (v: number, c: number, zona: number) => (Math.abs(v - c) > zona ? v - c - Math.sign(v - c) * zona : 0);
    return { ...a, tx: a.tx - fuerza * fuera(P.x, centro.x, 90), ty: a.ty - fuerza * fuera(P.y, centro.y, 90) };
  };
  const centroPrimerPlano = { x: 540, y: PRIMER_PLANO_Y };

  // 2. Cámara: la de la escena, el plano de la línea (primer plano o detalle), el zoom lento en
  //    las líneas dramáticas, el plano de reacción y el golpe de cámara de las bofetadas, encadenados.
  const cam = camara(ctx, t);
  let afin: Afin = cam.afin;
  let vineta = cam.vineta;
  const plano = planoEn(planos, t);
  // En el dramatic-zoom, igual: a medida que se acerca, acompaña la cara de su personaje si se
  // aleja de donde estaría quieto.
  const objetivoZoom = escena.camera === "dramatic-zoom" ? escena.cameraTarget : null;
  if (objetivoZoom && pos[objetivoZoom]) {
    const quieta = aplicarAfin(afin, { x: pos[objetivoZoom].x, y: pos[objetivoZoom].caraY });
    afin = acompanar(afin, objetivoZoom, quieta, sujetar((afin.s - 1.3) / 0.5));
  }
  /** Personaje enfocado en un primer plano: los demás se desenfocan. */
  let foco: string | null = null;
  let detalle = plano?.tipo === "detail" ? plano : null;
  if (plano?.tipo === "close-up") {
    // Corte seco al primer plano, que se acerca muy despacio mientras dura.
    afin = acompanar(zoomEn(plano.encuadre, acercamientoLento(t - plano.inicio), centroPrimerPlano), plano.quien, centroPrimerPlano);
    foco = plano.quien;
  } else if (plano?.tipo === "detail") {
    afin = plano.encuadre;
  }
  if (escena.camera !== "dramatic-zoom") {
    for (const l of tensas) {
      // En un primer plano solo si es de quien dice la línea.
      if (plano && !(plano.tipo === "close-up" && plano.quien === l.speaker)) continue;
      const w = empuje(t, l.start, l.end);
      if (w <= 0 || !estados[l.speaker]) continue;
      const P = aplicarAfin(afin, cara(l.speaker));
      afin = zoomEn(afin, 1 + 0.07 * w, P);
    }
  }
  const reaccion = [...listaReacciones].reverse().find((r) => t >= r.t0 && t <= r.t1 + 0.3 && estados[r.quien]);
  if (reaccion) {
    // Desde el plano de conjunto, la cámara se lanza hacia su cara; desde otro primer plano, corte seco.
    const entra = planoEn(planos, reaccion.t0 - 0.01)
      ? 1
      : Easing.out(Easing.back(1.3))(sujetar((t - reaccion.t0) / 0.2));
    const sale = planoEn(planos, reaccion.t1 + 0.01) ? (t <= reaccion.t1 ? 1 : 0) : 1 - suaveIO((t - reaccion.t1) / 0.3);
    const w = entra * sale;
    const encuadre = acompanar(
      zoomEn(reaccion.encuadre, acercamientoLento(t - reaccion.t0), centroPrimerPlano),
      reaccion.quien,
      centroPrimerPlano,
    );
    afin = mezclarAfin(afin, encuadre, w);
    vineta = Math.max(vineta, 0.4 * sujetar(w));
    if (w > 0.5) {
      foco = reaccion.quien;
      detalle = null;
    }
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
      // Con los brazos ocupados en un gesto, el objeto no se ve (la dirección lo evita).
      const objeto = e.gesto && e.gesto.p > 0.5 && datosP.brazos ? null : objetoEn(ctx, c.id, t);
      const otro = masCercano(ctx, c.id);
      const ladoObjeto = otro ? Math.sign(pos[otro].x - p.x) || 1 : p.x > 540 ? -1 : 1;
      // Brazos articulados: el gesto de la línea, la mano al hablar (hacia quien escucha) y el
      // objeto que sostiene.
      const pose = datosP.brazos
        ? poseBrazos({
            gesto: e.gesto,
            manos: e.manos,
            dir: ladoObjeto,
            tiempo: t,
            fase: random(c.id) * Math.PI * 2,
            objeto: objeto ? posicionObjeto(t - objeto.desde, ladoObjeto) : null,
          })
        : null;
      const delante = p.depth === "front";
      const filtros: string[] = [];
      // Desenfocados: los que no son el foco de un primer plano, y los de atrás y delante.
      if (foco && foco !== c.id) filtros.push("blur(5px) brightness(0.9)");
      else if (!foco && p.depth === "back") filtros.push("blur(1.6px) brightness(0.86) saturate(0.85)");
      else if (!foco && delante) filtros.push("blur(3px) brightness(0.9)");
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
              pose={pose}
              caraTapada={e.gesto?.tipo === "cover-face" && e.gesto.p > 0.5}
            />
          </div>
        ),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.z - b.z || a.orden - b.orden);

  const tr = efectoTransicion(entrada, salida, frame, frame - tramo.frames);

  // 4. Profundidad: el fondo se acerca menos que los personajes y se desenfoca en los primeros
  //    planos; en el plano detalle toda la escena queda desenfocada detrás del objeto.
  const afinFondo = paralaje(afin, cam.fondoX);
  const desenfoqueFondo = detalle ? 16 : 7 * sujetar((afin.s - 1.25) / 0.6);
  const quienDetalle = detalle ? datos.personajes[detalle.quien] : null;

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
            transform: sacudida ? `translateX(${sacudida}px)` : undefined,
            filter: camaraLenta > 0 ? `contrast(${1 + 0.15 * camaraLenta}) saturate(${1 + 0.35 * camaraLenta})` : undefined,
          }}
        >
          <AbsoluteFill
            style={{
              transformOrigin: "0 0",
              transform: cssAfin(afinFondo),
              filter: desenfoqueFondo > 0.3 ? `blur(${desenfoqueFondo.toFixed(1)}px)` : undefined,
            }}
          >
            <Fondo svg={datos.fondos[escena.background]} prefijo={`f${indice}`} x={cam.fondoX} />
          </AbsoluteFill>
          <AbsoluteFill
            style={{
              transformOrigin: "0 0",
              transform: cssAfin(afin),
              filter: detalle ? "blur(12px) brightness(0.75)" : undefined,
            }}
          >
            {/* Luz ambiente para separar a los personajes del fondo */}
            <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(20,5,15,0.35) 100%)" }} />
            {personajes.map((p) => p.puerta)}
            {personajes.map((p) => p.nodo)}
          </AbsoluteFill>
        </AbsoluteFill>
        {detalle && quienDetalle && (
          <ObjetoDetalle
            item={detalle.item}
            k={t - detalle.t0}
            dur={detalle.t1 - detalle.t0}
            tiempo={t}
            piel={quienDetalle.colores.skin}
            lado={pos[detalle.quien] && pos[detalle.quien].x > 540 ? -1 : 1}
          />
        )}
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
