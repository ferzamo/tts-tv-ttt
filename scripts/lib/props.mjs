// Construye los datos que recibe la plantilla de Remotion (ver src/tipos.ts).
import fs from "node:fs/promises";
import path from "node:path";
import { quitarEtiquetas } from "./etiquetas.mjs";
import { DIR_FONDOS } from "./rutas.mjs";

/** Colores de la etiqueta con el nombre en los subtítulos (texto blanco encima). */
export const COLORES_NOMBRE = ["#E0245E", "#2E86DE", "#8E44AD", "#16A085", "#D35400", "#B7950B", "#C0392B", "#2C3E50"];

const COLORES_POR_DEFECTO = { skin: "#e8b48f", hair: "#3b2418", outfit: "#7a1f3d", eyes: "#5b3a1e", lips: "#c0475a" };

const TRATAMIENTOS = /^(don|doña|dona|señor|señora|señorita|tía|tío|abuela|abuelo|doctor|doctora|dr\.|dra\.)$/i;

/** Nombre corto para la etiqueta de los subtítulos: "Doña Victoria Arango" → "Doña Victoria". */
export const nombreCorto = (nombre) => {
  const p = nombre.trim().split(/\s+/);
  return TRATAMIENTOS.test(p[0]) && p.length > 1 ? `${p[0]} ${p[1]}` : p[0];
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
      svg: await fs.readFile(rutaPersonaje(dir, c.id), "utf8"),
    };
  }

  const fondos = {};
  for (const id of new Set(parte.scenes.map((e) => e.background))) {
    fondos[id] = await fs.readFile(rutaFondo(id), "utf8");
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
  };
};
