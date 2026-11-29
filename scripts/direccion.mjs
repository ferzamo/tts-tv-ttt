// Dirección de partes escritas antes de que existieran algunos campos de puesta en escena
// (acción, objeto y reacción de cada línea; transición de cada escena): Claude lee la parte y
// decide lo que falta. No cambia nada del texto ni de las escenas (el audio no cambia) y respeta
// lo que ya estaba decidido. Las historias nuevas traen todo desde historia.mjs y no pasan por aquí.
import path from "node:path";
import { escribirJSON } from "./lib/archivos.mjs";
import { cargarCatalogos, esquemaDireccion, esquemaTransicion } from "./lib/catalogos.mjs";
import { pedir } from "./lib/claude.mjs";
import { dirHistoria } from "./lib/rutas.mjs";
import { validarDireccion } from "./lib/validar.mjs";
import { describirDireccion } from "./historia.mjs";

const CAMPOS_LINEA = ["action", "prop", "reaction"];

/** ¿Le falta a la parte algún campo de dirección? (partes de antes de que existiera). */
export const faltaDireccion = (parte) =>
  parte.scenes.some((e) => !("transition" in e) || e.lines.some((l) => CAMPOS_LINEA.some((k) => !(k in l))));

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
        required: ["transition", "lines"],
        properties: {
          transition: esquemaTransicion(cat),
          lines: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: CAMPOS_LINEA,
              properties: esquemaDireccion(cat, personajes),
            },
          },
        },
      },
    },
  },
});

/**
 * Junta la dirección con la parte, sin tocar los campos que ya tenía.
 * null si Claude no devolvió las mismas escenas y líneas.
 */
export const aplicarDireccion = (parte, direccion) => {
  if (direccion.scenes?.length !== parte.scenes.length) return null;
  if (parte.scenes.some((e, i) => direccion.scenes[i].lines?.length !== e.lines.length)) return null;
  const completar = (original, nuevo, campos) => {
    const res = { ...original };
    for (const k of campos) if (!(k in original)) res[k] = nuevo[k] ?? null;
    return res;
  };
  return {
    ...parte,
    scenes: parte.scenes.map((e, i) => ({
      ...completar(e, direccion.scenes[i], ["transition"]),
      lines: e.lines.map((l, j) => completar(l, direccion.scenes[i].lines[j], CAMPOS_LINEA)),
    })),
  };
};

/**
 * Completa la dirección de una parte a la que le falta y guarda historia.json.
 * Devuelve la historia (igual que estaba si no faltaba nada).
 */
export const dirigirParte = async ({ historia, numeroParte }) => {
  const parte = historia.parts.find((p) => p.part === numeroParte);
  if (!parte || !faltaDireccion(parte)) return historia;
  const cat = await cargarCatalogos();
  const personajes = historia.characters.map((c) => c.id);
  const system = `Eres la directora de escena de una serie de telenovelas animadas para TikTok. El guion ya está escrito y grabado: no cambias ni una palabra. Tu trabajo es decidir qué hacen los personajes en cada línea, qué objetos sacan, a quién se ve reaccionar y cómo se pasa de una escena a otra, para que el vídeo muestre lo que cuenta el guion.
${describirDireccion}
- transition de cada escena: fade (fundido, lo normal), cut (corte seco), black (fundido a negro: pasa el tiempo), flash (destello: revelación o golpe), swipe (barrido: cambio de lugar). null para que se elija sola.`;
  const escenas = parte.scenes.map((e, i) => ({
    escena: i + 1,
    fondo: e.background,
    personajesEnEscena: e.characters.map((c) => ({ id: c.id, accionDeEscena: c.action })),
    lineas: e.lines.map((l, j) => {
      const yaDecidido = Object.fromEntries(CAMPOS_LINEA.filter((k) => k in l).map((k) => [k, l[k]]));
      return { linea: j + 1, speaker: l.speaker, text: l.text, ...(Object.keys(yaDecidido).length ? { yaDecidido } : {}) };
    }),
  }));
  const usuario = `Personajes de la historia «${historia.title}»:
${historia.characters.map((c) => `- ${c.id}: ${c.name}. ${c.description}`).join("\n")}

Parte ${numeroParte}, escena a escena:
${JSON.stringify(escenas, null, 1)}

Devuelve, para cada una de las ${parte.scenes.length} escenas en el mismo orden, su transition y una entrada por cada una de sus líneas en el mismo orden, con su action, su prop y su reaction (o null). Lo que una línea trae en yaDecidido devuélvelo tal cual. Los personajes de cada acción, objeto y reacción tienen que estar en personajesEnEscena de esa escena. No uses enter ni appear: los personajes ya están en escena desde el principio.`;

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
      const lineas = dirigida.scenes.flatMap((e) => e.lines);
      const n = (k) => lineas.filter((l) => l[k]).length;
      console.log(`  parte ${numeroParte} dirigida: ${n("action")} acciones, ${n("prop")} objetos, ${n("reaction")} reacciones`);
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
