// Catálogos que la plantilla sabe dibujar y JSON Schemas generados a partir de ellos.
// Así Claude nunca puede pedir una expresión, acción, cámara o fondo que el render no conozca.
import { leerJSON } from "./archivos.mjs";
import { CATALOGOS, CATALOGO_FONDOS, CATALOGO_MUSICA } from "./rutas.mjs";

/** Pistas de música de fondo (assets/musica/catalogo.json); [] si no hay catálogo. */
export const cargarMusica = () => leerJSON(CATALOGO_MUSICA, []);

export const cargarCatalogos = async () => {
  const base = await leerJSON(CATALOGOS);
  const fondos = await leerJSON(CATALOGO_FONDOS);
  const musica = await cargarMusica();
  return { ...base, fondos, musica };
};

const texto = (description) => ({ type: "string", ...(description ? { description } : {}) });
const unoDe = (valores, description) =>
  valores ? { type: "string", enum: valores, ...(description ? { description } : {}) } : texto(description);
const nulable = (s) => ({ anyOf: [s, { type: "null" }] });
const objeto = (properties) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});
const lista = (items, description) => ({ type: "array", items, ...(description ? { description } : {}) });

/** Acción y objeto de una línea: lo que hace un personaje de la escena cuando empieza a sonar. */
export const esquemaDireccion = (cat, personajes) => ({
  action: nulable(
    objeto({
      character: unoDe(personajes, "Id del personaje de la escena que actúa"),
      action: unoDe(cat.lineActions),
      target: nulable(unoDe(personajes, "Id del personaje al que va dirigida, o null para el más cercano")),
    }),
  ),
  prop: nulable(
    objeto({
      character: unoDe(personajes, "Id del personaje de la escena que saca o enseña el objeto"),
      item: unoDe(cat.props),
    }),
  ),
  reaction: nulable(
    objeto({
      character: unoDe(personajes, "Id del personaje de la escena que reacciona (no quien habla)"),
      expression: unoDe(cat.expressions, "Expresión con la que reacciona"),
    }),
  ),
});

/** Transición de entrada a una escena (null: la elige el render). */
export const esquemaTransicion = (cat) => nulable(unoDe(cat.transitions, "Cómo se entra en esta escena desde la anterior"));

/**
 * Schema de una parte. Si se conocen los ids (al alargar una parte ya creada),
 * los fondos, personajes y hablantes van como enum; al crear la historia aún no
 * existen y se validan en código.
 */
export const esquemaParte = (cat, { fondos, personajes, hablantes } = {}) =>
  objeto({
    part: { type: "integer" },
    title: texto("Título corto de esta parte"),
    hook: texto("Primera frase: aparece en grande en pantalla y es lo primero que se oye"),
    recap: texto('Resumen de una frase para quien llega nuevo. "" en la parte 1'),
    caption: texto("Descripción para publicar en TikTok, con hashtags"),
    music: cat.musica?.length
      ? unoDe(cat.musica.map((m) => m.id), "Id de la música de fondo de esta parte")
      : { type: "null" },
    scenes: lista(
      objeto({
        background: unoDe(fondos, "Id de un fondo del catálogo o de los fondos nuevos de esta historia"),
        transition: esquemaTransicion(cat),
        camera: unoDe(cat.cameras),
        cameraTarget: nulable(unoDe(personajes, "Id del personaje al que hace zoom dramatic-zoom")),
        characters: lista(
          objeto({
            id: unoDe(personajes, "Id de un personaje de la historia"),
            position: unoDe(cat.positions),
            depth: unoDe(cat.depths),
            expression: unoDe(cat.expressions),
            action: unoDe(cat.actions),
          }),
        ),
        lines: lista(
          objeto({
            speaker: unoDe(hablantes, '"narrator" o el id de un personaje con voz que esté en la escena'),
            text: texto("Lo que se dice; puede llevar etiquetas de interpretación como [crying]"),
            expression: nulable(unoDe(cat.expressions, "Cambio de expresión de quien habla, o null")),
            ...esquemaDireccion(cat, personajes),
          }),
        ),
      }),
    ),
  });

export const esquemaHistoria = (cat, ranuras) =>
  objeto({
    title: texto(),
    synopsis: texto("Sinopsis completa de la historia, con el final"),
    tropes: lista(texto(), "Recursos del tema que combina"),
    setting: texto("País, ciudad y ambiente"),
    characters: lista(
      objeto({
        id: texto("Slug en minúsculas, sin acentos ni espacios. Ej: valeria"),
        name: texto(),
        kind: unoDe(["human", "animal"], "human: persona; animal: animal antropomórfico"),
        description: texto("Papel en la historia y aspecto físico detallado para el ilustrador"),
        gender: unoDe(["female", "male"]),
        colors: objeto({
          skin: texto("Color hex de la piel, ej. #e8b48f"),
          hair: texto("Color hex del pelo"),
          outfit: texto("Color hex principal de la ropa"),
          eyes: texto("Color hex de los ojos"),
          lips: texto("Color hex de los labios"),
        }),
        shirtText: nulable(texto("Texto en mayúsculas que el programa escribe en el pecho de su camiseta (solo si el tema lo pide)")),
        voiceSlot: ranuras.length ? nulable(unoDe(ranuras)) : { type: "null" },
      }),
    ),
    newBackgrounds: lista(
      objeto({
        id: texto("Slug en minúsculas, sin acentos"),
        description: texto("Descripción del lugar para el ilustrador, sin personas ni texto"),
        closestExisting: unoDe(cat.fondos.map((f) => f.id), "Fondo del catálogo más parecido (por si falla el dibujo)"),
      }),
      "Lugares propios de esta historia, distintos de todos los del catálogo",
    ),
    parts: lista(esquemaParte(cat)),
  });
