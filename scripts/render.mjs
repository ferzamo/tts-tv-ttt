// Remotion → salida/video.mp4 (y fotogramas sueltos para validar assets).
//
// Uso:
//   node scripts/render.mjs             renderiza salida/props.json (lo deja diario.mjs o preparar-studio.mjs)
//   node scripts/render.mjs --ejemplo   renderiza la historia de ejemplo con tiempos simulados (sin audio)
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { construirProps } from "./lib/props.mjs";
import { DIR_EJEMPLO, DIR_SALIDA, ENTRADA_REMOTION, PROPS, VIDEO, esPrincipal } from "./lib/rutas.mjs";
import { tiemposSimulados } from "./lib/tiempos.mjs";

/**
 * Empaqueta el proyecto de Remotion. La carpeta pública es salida/, así que el
 * audio tiene que estar generado antes de llamar a esto (se copia al empaquetar).
 */
export const empaquetar = async () => {
  await fs.mkdir(DIR_SALIDA, { recursive: true });
  // No copiar el vídeo anterior dentro del paquete.
  await fs.rm(VIDEO, { force: true });
  await ensureBrowser();
  return bundle({ entryPoint: ENTRADA_REMOTION, publicDir: DIR_SALIDA });
};

const concurrencia = () => Math.max(1, Math.min(8, os.availableParallelism?.() ?? os.cpus().length));

export const renderizarVideo = async ({ datos, serveUrl, salida = VIDEO }) => {
  const url = serveUrl ?? (await empaquetar());
  const inputProps = { datos };
  const composition = await selectComposition({ serveUrl: url, id: "Telenovela", inputProps });
  let ultimo = -1;
  await renderMedia({
    composition,
    serveUrl: url,
    codec: "h264",
    crf: 20,
    imageFormat: "jpeg",
    jpegQuality: 90,
    audioBitrate: "192k",
    outputLocation: salida,
    inputProps,
    concurrency: concurrencia(),
    timeoutInMilliseconds: 120_000,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== ultimo) {
        ultimo = pct;
        console.log(`  render ${pct} %`);
      }
    },
  });
  return { salida, duracion: composition.durationInFrames / composition.fps };
};

/** Renderiza un fotograma de una composición auxiliar (RevisionPersonaje, RevisionFondo, Galeria). */
export const renderizarFotograma = async ({ serveUrl, id, inputProps, salida, escala = 1, frame = 0 }) => {
  const composition = await selectComposition({ serveUrl, id, inputProps });
  await fs.mkdir(path.dirname(salida), { recursive: true });
  await renderStill({ composition, serveUrl, output: salida, inputProps, scale: escala, frame, imageFormat: "png" });
  return salida;
};

/** Datos de la historia de ejemplo (ejemplo/) con tiempos simulados, para afinar sin gastar audio. */
export const propsEjemplo = async (numeroParte = 1) => {
  const historia = await leerJSON(path.join(DIR_EJEMPLO, "historia.json"));
  const parte = historia.parts.find((p) => p.part === numeroParte);
  return construirProps({ historia, numeroParte, tiempos: tiemposSimulados(parte), dir: DIR_EJEMPLO });
};

if (esPrincipal(import.meta)) {
  const ejemplo = process.argv.includes("--ejemplo");
  let datos;
  if (ejemplo || !(await existe(PROPS))) {
    console.log("Renderizando la historia de ejemplo con tiempos simulados (sin audio)…");
    datos = await propsEjemplo();
    await escribirJSON(PROPS, datos);
  } else {
    datos = await leerJSON(PROPS);
    console.log(`Renderizando «${datos.titulo}», parte ${datos.parte} de ${datos.totalPartes}…`);
  }
  const { salida, duracion } = await renderizarVideo({ datos });
  console.log(`Vídeo listo: ${path.relative(process.cwd(), salida)} (${duracion.toFixed(1)} s)`);
}
