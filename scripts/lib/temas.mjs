// Temas de las historias (temas.md, en la raíz): cada apartado `## Nombre` es un tema, con una
// línea opcional `Opciones: …` y texto libre que se le pasa a Claude al inventar la historia.
// Cada historia nueva coge uno al azar, distinto del de la historia anterior.
import fs from "node:fs/promises";
import { TEMAS } from "./rutas.mjs";
import { slug } from "./validar.mjs";

/** Tema de las historias de antes de que hubiera temas. */
export const TEMA_POR_DEFECTO = "telenovela";

const OPCIONES = { "nombres repetibles": "nombresRepetibles" };

/** Lee los temas del texto de temas.md. Lo que hay antes del primer `## ` se ignora. */
export const parsearTemas = (texto) => {
  const temas = [];
  let actual = null;
  for (const linea of texto.replace(/\r\n/g, "\n").split("\n")) {
    const titulo = /^##\s+(.+?)\s*$/.exec(linea);
    if (titulo) {
      actual = { id: slug(titulo[1]), nombre: titulo[1], opciones: {}, lineas: [] };
      temas.push(actual);
      continue;
    }
    if (!actual) continue;
    const opciones = /^opciones\s*:\s*(.*)$/i.exec(linea.trim());
    if (opciones && !actual.lineas.some((l) => l.trim())) {
      for (const o of opciones[1].split(",").map((x) => x.trim().toLowerCase()).filter(Boolean)) {
        if (!OPCIONES[o]) throw new Error(`temas.md, «${actual.nombre}»: opción desconocida "${o}" (valen: ${Object.keys(OPCIONES).join(", ")})`);
        actual.opciones[OPCIONES[o]] = true;
      }
      continue;
    }
    actual.lineas.push(linea);
  }
  const res = temas.map(({ lineas, ...t }) => ({ ...t, texto: lineas.join("\n").trim() }));
  const ids = new Set();
  for (const t of res) {
    if (!t.id) throw new Error(`temas.md: el tema «${t.nombre}» necesita un nombre con letras`);
    if (ids.has(t.id)) throw new Error(`temas.md: hay dos temas que se llaman «${t.nombre}»`);
    if (!t.texto) throw new Error(`temas.md: el tema «${t.nombre}» no tiene descripción`);
    ids.add(t.id);
  }
  return res;
};

export const leerTemas = async (ruta = TEMAS) => {
  const temas = parsearTemas(await fs.readFile(ruta, "utf8"));
  if (!temas.length) throw new Error("temas.md no tiene ningún tema (apartados que empiecen por «## »)");
  return temas;
};

/** Tema de una historia ya guardada (o de una entrada del registro); las antiguas son telenovelas. */
export const idTema = (historia) => historia?.theme ?? TEMA_POR_DEFECTO;

/** Elige un tema al azar distinto del de la historia anterior (si hay más de uno). */
export const elegirTema = (temas, anterior, azar = Math.random) => {
  const candidatos = temas.length > 1 ? temas.filter((t) => t.id !== anterior) : temas;
  return candidatos[Math.floor(azar() * candidatos.length) % candidatos.length];
};

/** El tema de una historia por su id; si se borró de temas.md, el primero, para poder seguir con ella. */
export const temaDe = (temas, id) => temas.find((t) => t.id === id) ?? temas[0];
