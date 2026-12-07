// ¿Dirige otro modelo tan bien como Opus? Coge un vídeo ya preparado de la release "pendientes"
// (dirigido con Opus), le quita la dirección a su parte y se la pide a otro modelo con el mismo
// prompt, el mismo schema y las mismas validaciones que un encargo de `npm run preparar`. Renderiza
// esa versión y deja las dos en comparar/ para verlas una al lado de la otra.
//
// No toca historia.json ni la release. Gasta una o dos llamadas de Claude Code (de la suscripción,
// sin API) y unos minutos de render; el audio sale de .cache/elevenlabs (gratis si la parte no ha
// cambiado desde que se preparó).
//
//   node --env-file=.env scripts/comparar-direccion.mjs [modelo] [orden]
//     modelo  el que se prueba: sonnet (por defecto), haiku u opus
//     orden   el número del vídeo en la release (p. ej. 52); por defecto, el último, que es el que
//             más tarda en publicarse
import fs from "node:fs/promises";
import path from "node:path";
import { leerJSON } from "./lib/archivos.mjs";
import { claudeCode } from "./lib/claude-code.mjs";
import { clienteGitHub } from "./lib/github.mjs";
import { agruparAssets, assetsDe, nombreAsset, releasePendientes } from "./lib/pendientes.mjs";
import { construirProps } from "./lib/props.mjs";
import { RAIZ, dirHistoria } from "./lib/rutas.mjs";
import { comprobarDireccion, prepararDireccion, quitarDireccion, resumirDireccion } from "./direccion.mjs";
import { renderizarVideo } from "./render.mjs";
import { generarAudio } from "./voz.mjs";

const DIR = path.join(RAIZ, "comparar");
const INTENTOS = 3;

const modelo = process.argv[2] ?? "sonnet";
const orden = process.argv[3] ? Number(process.argv[3]) : null;
// Nada de la API de Claude: sin la clave, una llamada por error fallaría en vez de cobrar.
delete process.env.ANTHROPIC_API_KEY;

const gh = clienteGitHub();
const { videos } = agruparAssets(await assetsDe(gh, await releasePendientes(gh)));
if (!videos.length) throw new Error("No hay vídeos preparados en la release «pendientes»");
const v = orden == null ? videos.at(-1) : videos.find((x) => x.orden === orden);
if (!v) throw new Error(`No hay ningún vídeo ${orden} en la release (hay del ${videos[0].orden} al ${videos.at(-1).orden})`);

const historia = await leerJSON(path.join(dirHistoria(v.historia), "historia.json"));
const dirigida = historia.parts.find((p) => p.part === v.parte);
const sinDireccion = { ...historia, parts: historia.parts.map((p) => (p.part === v.parte ? quitarDireccion(p) : p)) };
console.log(`«${historia.title}», parte ${v.parte} (vídeo ${v.orden} de la release): dirección con ${modelo}…`);

await fs.mkdir(DIR, { recursive: true });
const base = path.join(DIR, nombreAsset(v, "").replace(/\.$/, ""));
const { system, usuario, schema } = await prepararDireccion({ historia: sinDireccion, numeroParte: v.parte });
const systemFile = `${base}.system.md`;
await fs.writeFile(systemFile, system);

// Como responderEncargo de preparar.mjs: si no pasa la validación, se le devuelve para que la corrija.
let peticion = usuario;
let nueva = null;
const gasto = { entrada: 0, salida: 0, segundos: 0 };
for (let i = 1; i <= INTENTOS && !nueva; i++) {
  const inicio = Date.now();
  const r = await claudeCode({ prompt: peticion, systemFile, schema, effort: "medium", modelo });
  gasto.segundos += (Date.now() - inicio) / 1000;
  const u = r.usage ?? {};
  gasto.entrada += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
  gasto.salida += u.output_tokens ?? 0;
  const c = await comprobarDireccion(sinDireccion, v.parte, r.structured_output);
  if (c.historia) nueva = c.historia;
  else {
    console.log(`  intento ${i}: no pasa la validación (${c.errores.length} problemas)\n    - ${c.errores.join("\n    - ")}`);
    peticion = `${usuario}\n\n---\n\nYa respondiste esto:\n\n${JSON.stringify(r.structured_output, null, 1)}\nNo pasa la validación:\n${c.errores.map((e) => `- ${e}`).join("\n")}\nCorrígelo y devuelve la respuesta completa otra vez.`;
  }
}
await fs.rm(systemFile, { force: true });
if (!nueva) throw new Error(`${modelo} no consigue una dirección válida en ${INTENTOS} intentos`);
const parteNueva = nueva.parts.find((p) => p.part === v.parte);

const videoActual = `${base}.actual.mp4`;
const videoNuevo = `${base}.${modelo}.mp4`;
console.log("  descargo el vídeo actual de la release…");
await gh.descargarAsset(v.mp4, videoActual);
const tiempos = await generarAudio({ historia: nueva, numeroParte: v.parte, dir: dirHistoria(v.historia) });
const datos = await construirProps({ historia: nueva, numeroParte: v.parte, tiempos, dir: dirHistoria(v.historia) });
console.log(`  renderizando la versión de ${modelo}…`);
await renderizarVideo({ datos, salida: videoNuevo });

console.log(`
Dirección de «${historia.title}», parte ${v.parte}:
  actual (release):  ${resumirDireccion(dirigida)}
  ${`${modelo}:`.padEnd(18)} ${resumirDireccion(parteNueva)}
  ${modelo}: ${gasto.entrada} tokens de entrada, ${gasto.salida} de salida, ${Math.round(gasto.segundos)} s

Para verlos:
  ${path.relative(RAIZ, videoActual)}
  ${path.relative(RAIZ, videoNuevo)}`);
