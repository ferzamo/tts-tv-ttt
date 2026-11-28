// Prepara una pista de música de fondo para assets/musica/: se queda con los primeros
// DURACION_MAX segundos (con fundido de salida si recorta), iguala el volumen a VOLUMEN_LUFS
// para que todas suenen igual de fuerte y la guarda en mp3. No toca el catálogo: la pista
// hay que añadirla a mano a assets/musica/catalogo.json con su ambiente y descripción.
//
// Uso: node scripts/musica.mjs <entrada.mp3> <id> [<entrada.mp3> <id>…]
// Usa el ffmpeg que trae Remotion (npx remotion ffmpeg), así que no hace falta instalarlo.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { DIR_MUSICA, RAIZ, esPrincipal } from "./lib/rutas.mjs";

/** Ningún vídeo pasa de ~100 s; si alguno dura más, la plantilla repite la pista. */
export const DURACION_MAX = 110;
/** Volumen al que se igualan las pistas; la plantilla lo baja después bajo las voces. */
export const VOLUMEN_LUFS = -20;
const FUNDIDO = 3;
const ID = /^[a-z0-9][a-z0-9-]{0,60}$/;

const remotion = (herramienta, args) =>
  execFileSync("npx", ["remotion", herramienta, "-hide_banner", ...args], {
    cwd: RAIZ,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 1 << 26,
  });

/** ffmpeg escribe las medidas de loudnorm en stderr. */
const ffmpegStderr = (args) => {
  const r = spawnSync("npx", ["remotion", "ffmpeg", "-hide_banner", "-nostats", ...args], { cwd: RAIZ, encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`ffmpeg falló: ${(r.stderr ?? r.error?.message ?? "").slice(-400)}`);
  return r.stderr;
};

const medir = (archivo) => {
  const salida = ffmpegStderr(["-t", String(DURACION_MAX), "-i", archivo, "-vn", "-af", `loudnorm=I=${VOLUMEN_LUFS}:TP=-1.5:LRA=20:print_format=json`, "-f", "null", "-"]);
  const json = salida.slice(salida.lastIndexOf("{"), salida.lastIndexOf("}") + 1);
  return JSON.parse(json);
};

export const duracion = (archivo) =>
  Number(remotion("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", archivo]).trim());

export const prepararPista = async (entrada, id) => {
  if (!ID.test(id)) throw new Error(`id no válido: "${id}" (minúsculas, números y guiones)`);
  const destino = path.join(DIR_MUSICA, `${id}.mp3`);
  await fs.mkdir(DIR_MUSICA, { recursive: true });
  const original = duracion(entrada);
  const m = medir(entrada);
  const filtros = [
    `loudnorm=I=${VOLUMEN_LUFS}:TP=-1.5:LRA=20:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`,
    "aresample=44100",
  ];
  if (original > DURACION_MAX) {
    const desde = DURACION_MAX - FUNDIDO;
    filtros.push(`volume='if(gt(t,${desde}),max(0,(${DURACION_MAX}-t)/${FUNDIDO}),1)':eval=frame`);
  }
  remotion("ffmpeg", [
    "-y", "-loglevel", "error",
    "-t", String(DURACION_MAX), "-i", entrada,
    "-af", filtros.join(","),
    "-map_metadata", "-1", "-vn",
    "-c:a", "libmp3lame", "-b:a", "128k", "-ar", "44100",
    destino,
  ]);
  const final = medir(destino);
  return { id, destino, duracion: Math.round(duracion(destino)), recortada: original > DURACION_MAX, lufs: Number(final.input_i) };
};

if (esPrincipal(import.meta)) {
  const args = process.argv.slice(2);
  if (!args.length || args.length % 2) {
    console.error("Uso: node scripts/musica.mjs <entrada.mp3> <id> [<entrada.mp3> <id>…]");
    process.exit(1);
  }
  for (let i = 0; i < args.length; i += 2) {
    const r = await prepararPista(args[i], args[i + 1]);
    console.log(`${r.id}: ${r.duracion} s${r.recortada ? " (recortada)" : ""}, ${r.lufs} LUFS → ${path.relative(RAIZ, r.destino)}`);
  }
  console.log("Añade las pistas nuevas a assets/musica/catalogo.json con su ambiente y descripción.");
}
