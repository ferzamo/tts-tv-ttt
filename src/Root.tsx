import React from "react";
import { CalculateMetadataFunction, Composition, Still, staticFile } from "remotion";
import { ANCHO_REVISION_BRAZOS, Galeria, RevisionBrazos, RevisionFondo, RevisionPersonaje, type PropsRevisionFondo, type PropsRevisionPersonaje } from "./Revision";
import { Telenovela, type PropsTelenovela } from "./Telenovela";
import type { DatosVideo } from "./tipos";

// En `remotion studio` no llegan props: se leen de salida/props.json (lo escribe
// scripts/preparar-studio.mjs o el último render). En el render real, scripts/render.mjs
// pasa los datos como inputProps y no se lee ningún fichero.
const leerPropsStudio = async (): Promise<DatosVideo | null> => {
  try {
    const r = await fetch(staticFile("props.json"));
    if (!r.ok) return null;
    return (await r.json()) as DatosVideo;
  } catch {
    return null;
  }
};

const metadatosVideo: CalculateMetadataFunction<PropsTelenovela> = async ({ props }) => {
  const datos = props.datos ?? (await leerPropsStudio());
  return {
    durationInFrames: datos?.tiempos.durationInFrames ?? 60,
    fps: datos?.tiempos.fps ?? 30,
    props: { datos },
  };
};

const metadatosPersonaje: CalculateMetadataFunction<PropsRevisionPersonaje> = async ({ props }) => {
  if (props.personaje) return { props };
  const datos = await leerPropsStudio();
  const primero = datos ? Object.values(datos.personajes)[0] : null;
  return { props: { personaje: primero ?? null } };
};

const metadatosFondo: CalculateMetadataFunction<PropsRevisionFondo> = async ({ props }) => {
  if (props.svg) return { props };
  const datos = await leerPropsStudio();
  const primero = datos ? Object.values(datos.fondos)[0] : null;
  return { props: { svg: primero ?? null } };
};

export const Root: React.FC = () => (
  <>
    <Composition
      id="Telenovela"
      component={Telenovela}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={60}
      defaultProps={{ datos: null } as PropsTelenovela}
      calculateMetadata={metadatosVideo}
    />
    <Composition
      id="Galeria"
      component={Galeria}
      width={2400}
      height={1700}
      fps={30}
      durationInFrames={150}
      defaultProps={{ personaje: null } as PropsRevisionPersonaje}
      calculateMetadata={metadatosPersonaje}
    />
    <Still
      id="RevisionPersonaje"
      component={RevisionPersonaje}
      width={600}
      height={800}
      defaultProps={{ personaje: null } as PropsRevisionPersonaje}
      calculateMetadata={metadatosPersonaje}
    />
    <Still
      id="RevisionBrazos"
      component={RevisionBrazos}
      width={ANCHO_REVISION_BRAZOS}
      height={900}
      defaultProps={{ personaje: null } as PropsRevisionPersonaje}
      calculateMetadata={metadatosPersonaje}
    />
    <Still
      id="RevisionFondo"
      component={RevisionFondo}
      width={1440}
      height={1920}
      defaultProps={{ svg: null } as PropsRevisionFondo}
      calculateMetadata={metadatosFondo}
    />
  </>
);
