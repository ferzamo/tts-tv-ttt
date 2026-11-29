// Dirección de partes escritas antes de que hubiera acciones y objetos por línea:
// Claude lee la parte y dice, línea a línea, qué hace cada personaje y qué objeto saca.
// No cambia nada del texto ni de las escenas (el audio no cambia). Las historias nuevas
// ya traen la dirección desde historia.mjs y no pasan por aquí.
import path from "node:path";
import { escribirJSON } from "./lib/archivos.mjs";
import { cargarCatalogos, esquemaDireccion } from "./lib/catalogos.mjs";
import { pedir } from "./lib/claude.mjs";
import { dirHistoria } from "./lib/rutas.mjs";
import { validarDireccion } from "./lib/validar.mjs";
import { describirDireccion } from "./historia.mjs";

/** ¿Es una parte de antes de la dirección por línea? (ninguna línea tiene el campo `action`). */
export const sinDireccion = (parte) => parte.scenes.every((e) => e.lines.every((l) => !("action" in l)));

const esquema = (cat, personajes) => ({
  type: "object",
  additionalProperties: false,
  required: ["scenes"],
  properties: {
    scenes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["lines"],
        properties: {
          lines: {
            type: "array",
            items: { type: "object", additionalProperties: false, required: ["action", "prop"], properties: esquemaDireccion(cat, personajes) },
          },
        },
      },
    },
  },
});

/** Junta la dirección con la parte; null si Claude no devolvió las mismas escenas y líneas. */
export const aplicarDireccion = (parte, direccion) => {
  if (direccion.scenes?.length !== parte.scenes.length) return null;
  if (parte.scenes.some((e, i) => direccion.scenes[i].lines?.length !== e.lines.length)) return null;
  return {
    ...parte,
    scenes: parte.scenes.map((e, i) => ({
      ...e,
      lines: e.lines.map((l, j) => ({ ...l, action: direccion.scenes[i].lines[j].action, prop: direccion.scenes[i].lines[j].prop })),
    })),
  };
};

/**
 * Añade acciones y objetos a una parte que no los tiene y guarda historia.json.
 * Devuelve la historia (igual que estaba si la parte ya tenía dirección).
 */
export const dirigirParte = async ({ historia, numeroParte }) => {
  const parte = historia.parts.find((p) => p.part === numeroParte);
  if (!parte || !sinDireccion(parte)) return historia;
  const cat = await cargarCatalogos();
  const personajes = historia.characters.map((c) => c.id);
  const system = `Eres la directora de escena de una serie de telenovelas animadas para TikTok. El guion ya está escrito y grabado: no cambias ni una palabra. Tu trabajo es decidir qué hacen los personajes en cada línea y qué objetos sacan, para que el vídeo muestre lo que cuenta el guion.
${describirDireccion}`;
  const escenas = parte.scenes.map((e, i) => ({
    escena: i + 1,
    personajesEnEscena: e.characters.map((c) => c.id),
    lineas: e.lines.map((l, j) => ({ linea: j + 1, speaker: l.speaker, text: l.text })),
  }));
  const usuario = `Personajes de la historia «${historia.title}»:
${historia.characters.map((c) => `- ${c.id}: ${c.name}. ${c.description}`).join("\n")}

Parte ${numeroParte}, escena a escena:
${JSON.stringify(escenas, null, 1)}

Devuelve, para cada una de las ${parte.scenes.length} escenas en el mismo orden, una entrada por cada una de sus líneas en el mismo orden, con su action y su prop (o null). El personaje de cada acción y de cada objeto tiene que estar en personajesEnEscena de esa escena.`;

  const messages = [{ role: "user", content: usuario }];
  for (let intento = 0; ; intento++) {
    const { mensaje, datos } = await pedir({
      system,
      messages,
      schema: esquema(cat, personajes),
      effort: "medium",
      maxTokens: 16000,
      etiqueta: `dirección parte ${numeroParte}`,
    });
    const dirigida = aplicarDireccion(parte, datos);
    const errores = dirigida ? validarDireccion(dirigida, cat) : ["No tiene las mismas escenas y líneas que la parte"];
    if (!errores.length) {
      historia.parts = historia.parts.map((p) => (p.part === numeroParte ? dirigida : p));
      await escribirJSON(path.join(dirHistoria(historia.id), "historia.json"), historia);
      const n = dirigida.scenes.flatMap((e) => e.lines).filter((l) => l.action || l.prop).length;
      console.log(`  parte ${numeroParte} dirigida: ${n} líneas con acción u objeto`);
      return historia;
    }
    console.warn(`  la dirección no pasa la validación:\n    - ${errores.join("\n    - ")}`);
    if (intento >= 1) throw new Error(`No se pudo dirigir la parte ${numeroParte}`);
    messages.push(
      { role: "assistant", content: mensaje.content },
      { role: "user", content: `Problemas:\n- ${errores.join("\n- ")}\n\nCorrígelos y devuelve la dirección completa.` },
    );
  }
};
