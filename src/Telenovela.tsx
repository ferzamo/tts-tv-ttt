import React from "react";
import { AbsoluteFill, Html5Audio, Sequence, interpolate, staticFile } from "remotion";
import { EscenaVideo, FUNDIDO } from "./Escena";
import { Cierre, Portada } from "./Rotulos";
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

/**
 * Música de fondo durante todo el vídeo: entra con un fundido, se queda bajita mientras se
 * habla, sube al acabar la última línea (el "Continuará…") y se apaga en el último momento.
 * Si el vídeo dura más que la pista, la repite.
 */
const Musica: React.FC<{ datos: DatosVideo }> = ({ datos }) => {
  const { musica, tiempos } = datos;
  if (!musica) return null;
  const { fps, durationInFrames: fin } = tiempos;
  const base = musica.volumen;
  const finVoz = Math.round((tiempos.lines[tiempos.lines.length - 1]?.end ?? 0) * fps);
  // Puntos de la curva, siempre crecientes aunque el vídeo sea muy corto.
  const marcas = [0, Math.round(0.6 * fps), finVoz, finVoz + Math.round(0.5 * fps), fin - Math.round(0.8 * fps), fin];
  for (let i = 1; i < marcas.length; i++) marcas[i] = Math.max(marcas[i], marcas[i - 1] + 1);
  const niveles = [0, base, base, base * SUBIDA_CIERRE, base * SUBIDA_CIERRE, 0];
  return (
    <Html5Audio
      src={staticFile(musica.archivo)}
      name={`Música: ${musica.id}`}
      loop
      loopVolumeCurveBehavior="extend"
      volume={(f) => interpolate(f, marcas, niveles, { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
    />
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
            durationInFrames={Math.max(1, tramo.frames + (i === ultima ? 0 : FUNDIDO))}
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
      <Subtitulos datos={datos} />
      <Portada datos={datos} />
      <Cierre datos={datos} />
    </AbsoluteFill>
  );
};
