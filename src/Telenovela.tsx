import React from "react";
import { AbsoluteFill, Html5Audio, Sequence, staticFile } from "remotion";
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
      <Subtitulos datos={datos} />
      <Portada datos={datos} />
      <Cierre datos={datos} />
    </AbsoluteFill>
  );
};
