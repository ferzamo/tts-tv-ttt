// Remotion → salida/video.mp4 (y fotogramas sueltos para validar assets).
//
// Uso: npm run render   renderiza salida/props.json (lo dejan diario.mjs, voz.mjs o preparar-studio.mjs)
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { existe, leerJSON } from "./lib/archivos.mjs";
import { filtroVolumen, medirVolumen, remotion } from "./lib/ffmpeg.mjs";
import { DIR_SALIDA, ENTRADA_REMOTION, PROPS, VIDEO, esPrincipal } from "./lib/rutas.mjs";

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

/**
 * Volumen final de cada vídeo: −14 LUFS, el habitual en redes sociales (las voces de ElevenLabs
 * salen a unos −20, que en el móvil se oye bajo). Pico objetivo −2 dBTP: al codificar en AAC
 * sube hasta ~−1, sin llegar a saturar.
 */
export const VOLUMEN_VIDEO = { lufs: -14, pico: -2, lra: 11 };

/**
 * Iguala el volumen de todo el audio del vídeo (voces y música a la vez, sin cambiar la mezcla)
 * con loudnorm en dos pasadas. La imagen se copia sin volver a codificarla.
 */
export const normalizarVolumen = async (archivo) => {
  const m = medirVolumen(archivo, VOLUMEN_VIDEO);
  const temporal = archivo.replace(/\.mp4$/, ".volumen.mp4");
  remotion("ffmpeg", [
    "-y", "-loglevel", "error",
    "-i", archivo,
    "-map", "0:v:0", "-map", "0:a:0",
    "-c:v", "copy",
    "-af", `${filtroVolumen(m, VOLUMEN_VIDEO)},aresample=48000`,
    "-c:a", "aac", "-b:a", "192k",
    "-movflags", "+faststart",
    temporal,
  ]);
  await fs.rename(temporal, archivo);
  const final = medirVolumen(archivo, VOLUMEN_VIDEO);
  return { antes: Number(m.input_i), despues: Number(final.input_i), pico: Number(final.input_tp) };
};

const concurrencia = () => Math.max(1, Math.min(8, os.availableParallelism?.() ?? os.cpus().length));

/**
 * OpenGL de Chrome para el render. En un Mac, "angle" usa la GPU y renderiza mucho más rápido que
 * el swangle por software de los runners de Actions (lo de por defecto). REMOTION_GL lo cambia
 * (angle, swangle, egl, swiftshader, vulkan, angle-egl).
 */
export const glRender = (plataforma = process.platform, valor = process.env.REMOTION_GL) =>
  valor?.trim() || (plataforma === "darwin" ? "angle" : null);

const opcionesChromium = () => {
  const gl = glRender();
  return gl ? { gl } : {};
};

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
    chromiumOptions: opcionesChromium(),
    timeoutInMilliseconds: 120_000,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 10) * 10;
      if (pct !== ultimo) {
        ultimo = pct;
        console.log(`  render ${pct} %`);
      }
    },
  });
  const v = await normalizarVolumen(salida);
  console.log(`  volumen: ${v.antes} → ${v.despues} LUFS (pico ${v.pico} dBTP)`);
  return { salida, duracion: composition.durationInFrames / composition.fps };
};

/** Renderiza un fotograma de una composición auxiliar (RevisionPersonaje, RevisionFondo, Galeria). */
export const renderizarFotograma = async ({ serveUrl, id, inputProps, salida, escala = 1, frame = 0 }) => {
  const composition = await selectComposition({ serveUrl, id, inputProps });
  await fs.mkdir(path.dirname(salida), { recursive: true });
  await renderStill({ composition, serveUrl, output: salida, inputProps, scale: escala, frame, imageFormat: "png", chromiumOptions: opcionesChromium() });
  return salida;
};

if (esPrincipal(import.meta)) {
  if (!(await existe(PROPS))) {
    console.error("No hay salida/props.json: ejecuta antes `npm run diario` o `npm run studio`.");
    process.exit(1);
  }
  const datos = await leerJSON(PROPS);
  console.log(`Renderizando «${datos.titulo}», parte ${datos.parte} de ${datos.totalPartes}${datos.tiempos.simulado ? " (tiempos simulados, sin audio)" : ""}…`);
  const { salida, duracion } = await renderizarVideo({ datos });
  console.log(`Vídeo listo: ${path.relative(process.cwd(), salida)} (${duracion.toFixed(1)} s)`);
}
