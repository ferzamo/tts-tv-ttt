// Vuelve a renderizar con la plantilla actual (src/) los vídeos que ya esperan en la release
// "pendientes" y los sustituye allí sin cambiar su orden, su nombre ni su JSON. Sirve para que un
// cambio de la plantilla (p. ej. la portada) llegue también a los vídeos ya preparados.
//
// No gasta nada: la dirección y lo alargado están en historia.json y el audio sale de
// .cache/elevenlabs. Se ejecuta sin la clave de ElevenLabs, así que si una línea no está en la
// caché ese vídeo falla (y se queda como estaba) en vez de pagar por generarla otra vez. Tampoco
// lo cambia si el audio no dura lo mismo que el vídeo subido (la parte cambió desde entonces).
//
// El nuevo se sube con un nombre provisional, que el workflow no toma por un vídeo preparado, y
// solo entonces se borra el antiguo y se renombra el nuevo. Nunca mientras el workflow puede estar
// publicando (una franja que aún no tiene vídeo, o a menos de 5 minutos de una): ahí espera.
//
//   node --env-file=.env scripts/rerenderizar.mjs [orden...]
//     sin argumentos, todos, del más antiguo al más nuevo; con números, solo esos (p. ej. 53)
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { leerJSON } from "./lib/archivos.mjs";
import { configHorario } from "./lib/config.mjs";
import { clienteGitHub } from "./lib/github.mjs";
import { agruparAssets, assetsDe, nombreAsset, releasePendientes } from "./lib/pendientes.mjs";
import { construirProps } from "./lib/props.mjs";
import { dirHistoria } from "./lib/rutas.mjs";
import { decidir } from "./toca-hoy.mjs";
import { renderizarVideo } from "./render.mjs";
import { generarAudio } from "./voz.mjs";

/** Prefijo del nombre provisional: no empieza por un número, así que no cuenta como vídeo. */
const PROVISIONAL = "nuevo-";
/** Minutos antes de una franja en los que ya no se cambia nada. */
const ANTES_DE_FRANJA = 5;

// Ni ElevenLabs ni Claude: solo lo que ya está en la caché.
process.env.ELEVENLABS_API_KEY = "solo-cache";
delete process.env.ANTHROPIC_API_KEY;

const gh = clienteGitHub();
const { horas, zona } = configHorario();
const elegidos = process.argv.slice(2).map(Number);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const minutosHastaFranja = (ahora) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: zona, hour: "numeric", minute: "numeric", hourCycle: "h23" })
      .formatToParts(ahora)
      .map((x) => [x.type, Number(x.value)]),
  );
  const ya = p.hour * 60 + p.minute;
  return Math.min(...horas.map((h) => (h * 60 - ya + 24 * 60) % (24 * 60)));
};

/** Espera a que el workflow no pueda estar publicando: con el registro de GitHub, no el local. */
const esperarHueco = async () => {
  for (;;) {
    const ahora = new Date();
    const rama = await gh.ramaPrincipal();
    const registro = JSON.parse(await gh.leerArchivo("historias/registro.json", rama));
    const { toca, motivo } = decidir({ ahora, horas, zona, registro, evento: "schedule" });
    const hasta = minutosHastaFranja(ahora);
    if (!toca && (hasta === 0 || hasta > ANTES_DE_FRANJA)) return;
    console.log(`  espero para cambiarlo: ${toca ? motivo : `faltan ${hasta} min para la próxima franja`}`);
    await espera(60_000);
  }
};

const buscar = async () => {
  const release = await releasePendientes(gh);
  return { release, assets: await assetsDe(gh, release) };
};

/** Pone su nombre de verdad a un asset provisional (con reintentos: sin él, el vídeo queda a medias). */
const renombrar = async (asset, nombre) => {
  for (let i = 1; ; i++) {
    try {
      return await gh.json(`/repos/${gh.repo}/releases/assets/${asset.id}`, { method: "PATCH", body: { name: nombre } });
    } catch (e) {
      if (i === 5) throw new Error(`no se pudo renombrar ${asset.name} a ${nombre} (renómbralo en GitHub, Releases → pendientes): ${e.message}`);
      await espera(5_000 * i);
    }
  }
};

let { release, assets } = await buscar();
if (!release) throw new Error("No existe la release «pendientes»");
// Restos de una ejecución cortada: si el antiguo ya se borró, el nuevo ocupa su sitio; si no, sobra.
for (const a of assets.filter((x) => x.name.startsWith(PROVISIONAL))) {
  const nombre = a.name.slice(PROVISIONAL.length);
  if (assets.some((x) => x.name === nombre)) await gh.borrarAsset(a);
  else {
    await renombrar(a, nombre);
    console.log(`Recuperado ${nombre} de una ejecución cortada`);
  }
}
if (assets.some((x) => x.name.startsWith(PROVISIONAL))) ({ assets } = await buscar());
const { videos } = agruparAssets(assets);
const lista = elegidos.length ? videos.filter((v) => elegidos.includes(v.orden)) : videos;
if (!lista.length) throw new Error("No hay vídeos que volver a renderizar");
console.log(`${lista.length} vídeos: del ${lista[0].orden} al ${lista.at(-1).orden}`);

const archivo = path.join(os.tmpdir(), "tts-tv-rerenderizar.mp4");
const fallos = [];
for (const v of lista) {
  const nombre = nombreAsset(v, "mp4");
  console.log(`\n${nombre}`);
  try {
    const meta = await gh.leerAssetJSON(v.json);
    const historia = await leerJSON(path.join(dirHistoria(v.historia), "historia.json"));
    const tiempos = await generarAudio({ historia, numeroParte: v.parte, dir: dirHistoria(v.historia) });
    if (Math.abs(tiempos.duration - meta.duracion) > 0.05) {
      throw new Error(`el audio dura ${tiempos.duration} s y el vídeo subido ${meta.duracion} s: la parte ha cambiado`);
    }
    const datos = await construirProps({ historia, numeroParte: v.parte, tiempos, dir: dirHistoria(v.historia) });
    const inicio = Date.now();
    const { duracion } = await renderizarVideo({ datos, salida: archivo });
    console.log(`  renderizado: ${duracion.toFixed(1)} s en ${Math.round((Date.now() - inicio) / 1000)} s`);

    const nuevo = await gh.subirAsset(release, `${PROVISIONAL}${nombre}`, archivo, "video/mp4");
    await esperarHueco();
    const actual = (await buscar()).assets.find((a) => a.name === nombre);
    if (actual?.id !== v.mp4.id) {
      await gh.borrarAsset(nuevo);
      console.log("  ya no está en la release (publicado mientras tanto): no se cambia");
      continue;
    }
    await gh.borrarAsset(actual);
    try {
      await renombrar(nuevo, nombre);
    } catch (e) {
      e.fatal = true;
      throw e;
    }
    console.log("  cambiado en la release");
  } catch (e) {
    if (e.fatal) throw e;
    console.log(`  ✗ se queda como estaba: ${e.message}`);
    fallos.push(`${nombre}: ${e.message}`);
  } finally {
    await fs.rm(archivo, { force: true });
  }
}

console.log(`\n${lista.length - fallos.length} de ${lista.length} vídeos cambiados.`);
if (fallos.length) {
  console.log(`Sin cambiar:\n- ${fallos.join("\n- ")}`);
  process.exitCode = 1;
}
