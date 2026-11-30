import React from "react";
import { AbsoluteFill, Html5Audio, Sequence, interpolate, staticFile } from "remotion";
import { EscenaVideo, TRANSICION } from "./Escena";
import { Cierre, Portada } from "./Rotulos";
import { Sonidos } from "./Sonidos";
import { Subtitulos } from "./Subtitulos";
import { MONTSERRAT } from "./fuentes";
import type { DatosVideo } from "./tipos";

export type PropsTelenovela = { datos: DatosVideo | null };

export const SinDatos: React.FC = () => (
  <AbsoluteFill
    style={{
      backgroundColor: "#1a0610",
      color: "#fff",
      fontFamily: MONTSERRAT,
      fontSize: 48,
      padding: 80,
      justifyContent: "center",
      textAlign: "center",
    }}
  >
    No hay datos que previsualizar. Ejecuta `npm run studio` (prepara salida/props.json).
  </AbsoluteFill>
);

/** Cuánto sube la música en el cierre, cuando ya nadie habla. */
const SUBIDA_CIERRE = 1.8;

/** Duración del fundido cruzado entre la pista y su relevo. */
const CRUCE_S = 3;
const LIMITAR = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/**
 * Música de fondo desde el primer fotograma: entra con un fundido, se queda bajita mientras se
 * habla, sube al acabar la última línea (el "Continuará…") y se apaga en el último momento.
 * Las pistas con final propio vienen colocadas (desde/relevo) para que ese final caiga en el
 * cierre; las demás se repiten si el vídeo dura más que la pista.
 */
const Musica: React.FC<{ datos: DatosVideo }> = ({ datos }) => {
  const { musica, tiempos } = datos;
  if (!musica) return null;
  const { fps, durationInFrames: fin } = tiempos;
  const base = musica.volumen;
  const finVoz = Math.round((tiempos.lines[tiempos.lines.length - 1]?.end ?? 0) * fps);
  // Puntos de la curva en fotogramas del vídeo, siempre crecientes aunque el vídeo sea muy corto.
  const marcas = [0, Math.round(0.6 * fps), finVoz, finVoz + Math.round(0.5 * fps), fin - Math.round(0.8 * fps), fin];
  for (let i = 1; i < marcas.length; i++) marcas[i] = Math.max(marcas[i], marcas[i - 1] + 1);
  const niveles = [0, base, base, base * SUBIDA_CIERRE, base * SUBIDA_CIERRE, 0];
  const curva = (frame: number) => interpolate(frame, marcas, niveles, LIMITAR);
  const src = staticFile(musica.archivo);

  if (!musica.relevo) {
    return (
      <Html5Audio
        src={src}
        name={`Música: ${musica.id}`}
        trimBefore={Math.round((musica.desde ?? 0) * fps)}
        loop={musica.repetir ?? true}
        loopVolumeCurveBehavior="extend"
        volume={curva}
      />
    );
  }
  // Fundido cruzado de igual potencia: la primera copia se apaga mientras entra el relevo.
  const en = Math.round(musica.relevo.en * fps);
  const cruce = Math.round(CRUCE_S * fps);
  const mezcla = (frame: number) => interpolate(frame, [en, en + cruce], [0, 1], LIMITAR) * (Math.PI / 2);
  return (
    <>
      <Sequence durationInFrames={en + cruce} name={`Música: ${musica.id}`}>
        <Html5Audio src={src} volume={(f) => curva(f) * Math.cos(mezcla(f))} />
      </Sequence>
      <Sequence from={en} name={`Música: ${musica.id} (relevo)`}>
        <Html5Audio
          src={src}
          trimBefore={Math.round(musica.relevo.desde * fps)}
          // f cuenta desde que entra el relevo; la curva va en fotogramas del vídeo.
          volume={(f) => curva(f + en) * Math.sin(mezcla(f + en))}
        />
      </Sequence>
    </>
  );
};

export const Telenovela: React.FC<PropsTelenovela> = ({ datos }) => {
  if (!datos) return <SinDatos />;
  const { tiempos } = datos;
  const fps = tiempos.fps;
  const ultima = datos.escenas.length - 1;
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {datos.escenas.map((_, i) => {
        const tramo = tiempos.scenes[i];
        return (
          <Sequence
            key={i}
            from={tramo.start}
            durationInFrames={Math.max(1, tramo.frames + (i === ultima ? 0 : TRANSICION))}
            name={`Escena ${i + 1}`}
          >
            <EscenaVideo datos={datos} indice={i} />
          </Sequence>
        );
      })}
      {tiempos.lines.map((l, i) =>
        l.file ? (
          <Sequence key={`a${i}`} from={Math.round(l.start * fps)} name={`${l.speaker}: ${l.text.slice(0, 30)}`}>
            <Html5Audio src={staticFile(`audio/${l.file}`)} />
          </Sequence>
        ) : null,
      )}
      <Musica datos={datos} />
      <Sonidos datos={datos} />
      <Subtitulos datos={datos} />
      <Portada datos={datos} />
      <Cierre datos={datos} />
    </AbsoluteFill>
  );
};
