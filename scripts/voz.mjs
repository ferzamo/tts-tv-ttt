// ElevenLabs → salida/audio/*.mp3 + salida/tiempos.json
//
// Uso en local (gasta créditos de ElevenLabs salvo lo que ya esté en .cache/elevenlabs):
//   node --env-file=.env scripts/voz.mjs --ejemplo
//   node --env-file=.env scripts/voz.mjs --historia <id> [--parte N]
import fs from "node:fs/promises";
import path from "node:path";
import { enParalelo, escribirJSON, leerJSON } from "./lib/archivos.mjs";
import { configElevenLabs } from "./lib/config.mjs";
import { duracionMp3, hablar } from "./lib/elevenlabs.mjs";
import { contarPalabras, lineasDeParte } from "./lib/guion.mjs";
import { construirProps } from "./lib/props.mjs";
import { DIR_AUDIO, DIR_EJEMPLO, PROPS, RAIZ, TIEMPOS, ULTIMO, dirHistoria, esPrincipal } from "./lib/rutas.mjs";
import { montarTiempos, palabrasDesdeAlineacion } from "./lib/tiempos.mjs";

/** Voz de cada hablante: el narrador y los personajes con voz asignada en historia.json. */
export const vozDe = (historia, speaker, narrador) => {
  if (speaker === "narrator") return narrador;
  const c = historia.characters.find((x) => x.id === speaker);
  if (!c) throw new Error(`Hablante desconocido: ${speaker}`);
  // El voiceId se copia al crear la historia; la ranura solo se usa si falta (historia de ejemplo).
  const id = c.voiceId || (c.voiceSlot ? process.env[`ELEVENLABS_${c.voiceSlot}`] : null);
  if (!id) throw new Error(`${c.name} habla pero no tiene voz asignada`);
  return id;
};

/**
 * Genera el audio de una parte y su línea de tiempo.
 * @returns {Promise<object>} el contenido de tiempos.json
 */
export const generarAudio = async ({ historia, numeroParte, dir, cache = true }) => {
  const { apiKey, modelo, narrador } = configElevenLabs();
  const parte = historia.parts.find((p) => p.part === numeroParte);
  if (!parte) throw new Error(`No existe la parte ${numeroParte}`);
  const lineas = lineasDeParte(parte);

  await fs.rm(DIR_AUDIO, { recursive: true, force: true });
  await fs.mkdir(DIR_AUDIO, { recursive: true });

  let nuevas = 0;
  const items = await enParalelo(lineas, 2, async (l, i) => {
    const r = await hablar({
      apiKey,
      modelo,
      voiceId: vozDe(historia, l.speaker, narrador),
      texto: l.text,
      anterior: lineas[i - 1]?.text,
      siguiente: lineas[i + 1]?.text,
      cache,
    });
    if (!r.cacheado) nuevas++;
    const file = `linea-${String(i).padStart(3, "0")}.mp3`;
    await fs.writeFile(path.join(DIR_AUDIO, file), r.audio);
    return { ...l, file, duracion: duracionMp3(r.audio), words: palabrasDesdeAlineacion(r.alignment) };
  });

  const tiempos = montarTiempos(items);
  await escribirJSON(TIEMPOS, tiempos);
  await escribirJSON(ULTIMO, { historia: historia.id, dir: path.relative(RAIZ, dir), parte: numeroParte });
  const caracteres = lineas.reduce((n, l) => n + l.text.length, 0);
  console.log(
    `  audio: ${lineas.length} líneas (${nuevas} nuevas, ~${caracteres} caracteres), ${contarPalabras(parte)} palabras, ${tiempos.duration.toFixed(1)} s`,
  );
  return tiempos;
};

const argumento = (nombre) => {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

if (esPrincipal(import.meta)) {
  let dir;
  if (process.argv.includes("--ejemplo")) dir = DIR_EJEMPLO;
  else if (argumento("--historia")) dir = dirHistoria(argumento("--historia"));
  else {
    console.error("Uso: node --env-file=.env scripts/voz.mjs --ejemplo | --historia <id> [--parte N]");
    process.exit(1);
  }
  const historia = await leerJSON(path.join(dir, "historia.json"));
  const numeroParte = Number(argumento("--parte") ?? 1);
  const tiempos = await generarAudio({ historia, numeroParte, dir, cache: !process.argv.includes("--sin-cache") });
  await escribirJSON(PROPS, await construirProps({ historia, numeroParte, tiempos, dir }));
  console.log("Listo. Previsualiza con `npm run studio` o renderiza con `npm run render`.");
}
