// Construye los datos que recibe la plantilla de Remotion (ver src/tipos.ts).
import fs from "node:fs/promises";
import path from "node:path";
import { cargarMusica } from "./catalogos.mjs";
import { quitarEtiquetas } from "./etiquetas.mjs";
import { CATALOGO_EFECTOS, DIR_EFECTOS, DIR_EFECTOS_SALIDA, DIR_FONDOS, DIR_MUSICA, DIR_MUSICA_SALIDA } from "./rutas.mjs";
import { existe, leerJSON } from "./archivos.mjs";

/** Colores de la etiqueta con el nombre en los subtítulos (texto blanco encima). */
export const COLORES_NOMBRE = ["#E0245E", "#2E86DE", "#8E44AD", "#16A085", "#D35400", "#B7950B", "#C0392B", "#2C3E50"];

const COLORES_POR_DEFECTO = { skin: "#e8b48f", hair: "#3b2418", outfit: "#7a1f3d", eyes: "#5b3a1e", lips: "#c0475a" };

const TRATAMIENTOS = /^(don|doña|dona|señor|señora|señorita|tía|tío|abuela|abuelo|doctor|doctora|dr\.|dra\.)$/i;

/** Nombre corto para la etiqueta de los subtítulos: "Doña Victoria Arango" → "Doña Victoria". */
export const nombreCorto = (nombre) => {
  const p = nombre.trim().split(/\s+/);
  return TRATAMIENTOS.test(p[0]) && p.length > 1 ? `${p[0]} ${p[1]}` : p[0];
};

/**
 * Volumen de la música bajo las voces. Las pistas están igualadas a -20 LUFS (scripts/musica.mjs)
 * y las voces de ElevenLabs salen a unos -20 LUFS: 0,2 la deja unos 14 dB por debajo.
 */
export const VOLUMEN_MUSICA = 0.2;

/**
 * Pista de la parte: la que eligió Claude, o, en historias de antes de la música (o si su
 * pista ya no está en el catálogo), una fija según la historia y la parte.
 */
export const elegirMusica = (catalogo, historia, parte) => {
  if (!catalogo.length) return null;
  if (catalogo.some((m) => m.id === parte.music)) return parte.music;
  let h = 0;
  for (const c of `${historia.id}#${parte.part}`) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return catalogo[h % catalogo.length].id;
};

const r2 = (x) => Math.round(x * 100) / 100;

/** Segundos de vídeo, después de que entre el relevo, en los que empieza el fundido cruzado. */
export const RELEVO_TRAS = 12;

/**
 * Cómo suena la pista dentro del vídeo; la música empieza siempre con el vídeo.
 * - Recortadas a 110 s (sin `ending`): desde su principio, repitiéndose si hiciera falta.
 * - Con final propio (`ending`: segundo en que empieza ese final; después solo queda la cola):
 *   ese final tiene que caer donde acaba la última frase, para que la cola suene bajo el
 *   "Continuará…". Si sobra pista, se salta su principio (`desde`). Si falta, suena desde el
 *   principio y a mitad de vídeo entra un relevo: otra copia adelantada (la que llega a su final
 *   en el cierre), con un fundido cruzado bajo las voces. `relevo.en` es el segundo del vídeo
 *   en que entra y `relevo.desde`, el segundo de la pista por el que entra.
 */
export const colocarMusica = (pista, finVoz) => {
  if (!pista?.ending) return { desde: 0, repetir: true, relevo: null };
  const sobra = pista.ending - finVoz;
  if (sobra >= 0) return { desde: r2(sobra), repetir: false, relevo: null };
  const en = -sobra + RELEVO_TRAS;
  return { desde: 0, repetir: false, relevo: { en: r2(en), desde: r2(en + sobra) } };
};

/** Copia la pista a salida/musica/ (la carpeta pública de Remotion) y devuelve su ruta relativa. */
const prepararMusica = async (id) => {
  await fs.rm(DIR_MUSICA_SALIDA, { recursive: true, force: true });
  await fs.mkdir(DIR_MUSICA_SALIDA, { recursive: true });
  await fs.copyFile(path.join(DIR_MUSICA, `${id}.mp3`), path.join(DIR_MUSICA_SALIDA, `${id}.mp3`));
  return `musica/${id}.mp3`;
};

/**
 * Efectos de sonido del catálogo que tienen su mp3, copiados a salida/efectos para el render:
 * { id: { archivo, volumen } }. Sin catálogo o sin mp3, el vídeo sale sin efectos.
 */
export const prepararEfectos = async () => {
  const catalogo = await leerJSON(CATALOGO_EFECTOS, []);
  await fs.rm(DIR_EFECTOS_SALIDA, { recursive: true, force: true });
  const res = {};
  for (const e of catalogo) {
    const origen = path.join(DIR_EFECTOS, `${e.id}.mp3`);
    if (!(await existe(origen))) continue;
    await fs.mkdir(DIR_EFECTOS_SALIDA, { recursive: true });
    await fs.copyFile(origen, path.join(DIR_EFECTOS_SALIDA, `${e.id}.mp3`));
    res[e.id] = { archivo: `efectos/${e.id}.mp3`, volumen: e.volumen ?? 0.4 };
  }
  return res;
};

export const rutaFondo = (id) => path.join(DIR_FONDOS, `${id}.svg`);
export const rutaPersonaje = (dir, id) => path.join(dir, "personajes", `${id}.svg`);

/**
 * @param {object} o
 * @param {object} o.historia   contenido de historia.json
 * @param {number} o.numeroParte
 * @param {object} o.tiempos    contenido de tiempos.json
 * @param {string} o.dir        carpeta de la historia (para sus personajes)
 */
export const construirProps = async ({ historia, numeroParte, tiempos, dir }) => {
  const parte = historia.parts.find((p) => p.part === numeroParte);
  if (!parte) throw new Error(`La historia ${historia.id} no tiene parte ${numeroParte}`);

  // Los que salen en escena y los que hablan (el nombre hace falta en los subtítulos).
  const usados = new Set(parte.scenes.flatMap((e) => [...e.characters.map((c) => c.id), ...e.lines.map((l) => l.speaker)]));
  const personajes = {};
  for (const [i, c] of historia.characters.entries()) {
    if (!usados.has(c.id)) continue;
    personajes[c.id] = {
      id: c.id,
      nombre: nombreCorto(c.name),
      color: COLORES_NOMBRE[i % COLORES_NOMBRE.length],
      colores: { ...COLORES_POR_DEFECTO, ...(c.colors ?? {}) },
      genero: c.gender === "male" ? "male" : "female",
      animal: c.kind === "animal",
      camiseta: c.shirtText ?? null,
      svg: await fs.readFile(rutaPersonaje(dir, c.id), "utf8"),
      // Brazos articulados que se mueven bien (los de antes, o los que no pasaron la revisión, quietos).
      brazos: c.arms === true,
    };
  }

  const fondos = {};
  for (const id of new Set(parte.scenes.map((e) => e.background))) {
    fondos[id] = await fs.readFile(rutaFondo(id), "utf8");
  }

  // Sin música el vídeo sale igual: no merece la pena perder el día por una pista.
  let musica = null;
  const catalogo = await cargarMusica();
  const idMusica = elegirMusica(catalogo, historia, parte);
  if (idMusica) {
    try {
      const pista = catalogo.find((m) => m.id === idMusica);
      const finVoz = tiempos.lines.at(-1)?.end ?? 0;
      musica = {
        id: idMusica,
        archivo: await prepararMusica(idMusica),
        volumen: VOLUMEN_MUSICA,
        ...colocarMusica(pista, finVoz),
      };
    } catch (e) {
      console.warn(`  sin música: no se pudo preparar "${idMusica}" (${e.message})`);
    }
  }

  return {
    titulo: historia.title,
    parte: parte.part,
    totalPartes: historia.parts.length,
    hook: quitarEtiquetas(parte.hook),
    esFinal: parte.part === historia.parts.length,
    personajes,
    fondos,
    escenas: parte.scenes,
    tiempos,
    musica,
    efectos: await prepararEfectos(),
  };
};
