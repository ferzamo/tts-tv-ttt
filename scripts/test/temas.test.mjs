import assert from "node:assert/strict";
import { test } from "node:test";
import { TEMA_POR_DEFECTO, elegirTema, idTema, leerTemas, parsearTemas, temaDe } from "../lib/temas.mjs";
import { cargarCatalogos } from "../lib/catalogos.mjs";
import { validarHistoria } from "../lib/validar.mjs";

const TEXTO = `# Temas

Texto de ayuda que no es un tema.
**Cómo añadir un tema:** con \`## \` al principio.

## Telenovela
Drama latino.
- Hashtags: #telenovela

## Horóscopo
Opciones: nombres repetibles

Los signos del zodiaco.
Opciones: esto ya es texto del tema
`;

test("temas.md se lee por apartados, con sus opciones", () => {
  const temas = parsearTemas(TEXTO);
  assert.deepEqual(temas.map((t) => t.id), ["telenovela", "horoscopo"]);
  assert.equal(temas[0].nombre, "Telenovela");
  assert.equal(temas[0].texto, "Drama latino.\n- Hashtags: #telenovela");
  assert.deepEqual(temas[0].opciones, {});
  assert.deepEqual(temas[1].opciones, { nombresRepetibles: true });
  // Solo cuenta la línea de opciones de justo debajo del título.
  assert.match(temas[1].texto, /Opciones: esto ya es texto del tema$/);
  assert.throws(() => parsearTemas("## A\nOpciones: inventada\ntexto"), /opción desconocida "inventada"/);
  assert.throws(() => parsearTemas("## A\n\n## B\ntexto"), /«A» no tiene descripción/);
  assert.throws(() => parsearTemas("## Ánimo\nx\n## animo\ny"), /dos temas/);
});

test("el temas.md del repo tiene los temas de partida", async () => {
  const temas = await leerTemas();
  assert.deepEqual(temas.map((t) => t.id), ["telenovela", "horoscopo", "paridas-random"]);
  assert.ok(temas.every((t) => t.texto.length > 200));
  assert.ok(temas.find((t) => t.id === "horoscopo").opciones.nombresRepetibles);
});

test("el tema se elige al azar sin repetir el de la historia anterior ni, si se puede, los que están en curso", () => {
  const temas = parsearTemas("## A\na\n## B\nb\n## C\nc");
  for (const azar of [0, 0.34, 0.5, 0.67, 0.999]) {
    assert.notEqual(elegirTema(temas, { anterior: "b" }, () => azar).id, "b");
    // B fue la última y A sigue en curso: solo queda C.
    assert.equal(elegirTema(temas, { anterior: "b", enCurso: ["a", "b"] }, () => azar).id, "c");
    // Si todas están en curso, al menos no repite la última.
    assert.notEqual(elegirTema(temas, { anterior: "b", enCurso: ["a", "b", "c"] }, () => azar).id, "b");
  }
  const vistos = new Set([0, 0.5, 0.99].map((x) => elegirTema(temas, { anterior: "a" }, () => x).id));
  assert.deepEqual([...vistos].sort(), ["b", "c"]);
  // Con un solo tema, se repite.
  assert.equal(elegirTema(parsearTemas("## A\na"), { anterior: "a", enCurso: ["a"] }, () => 0.5).id, "a");
  // Las historias de antes de los temas eran telenovelas; un tema borrado cae en el primero.
  assert.equal(idTema({}), TEMA_POR_DEFECTO);
  assert.equal(temaDe(temas, "borrado").id, "a");
});

test("los nombres solo se pueden repetir en los temas que lo permiten, y shirtText va en mayúsculas", async () => {
  const cat = await cargarCatalogos();
  const pj = (id, name, extra = {}) => ({ id, name, kind: "human", gender: "female", colors: {}, voiceSlot: null, shirtText: null, ...extra });
  const h = {
    title: "Nueva",
    characters: [pj("aries", "Aries", { shirtText: "ARIES" }), pj("leo", "Leo", { shirtText: "Leo" })],
    newBackgrounds: [],
    parts: [],
  };
  const ctx = (tema) => ({
    cat,
    voces: [],
    partes: { min: 0, max: 5 },
    registro: { stories: [{ title: "Vieja", characters: ["Aries", "Tauro"] }] },
    plan: { disponibles: [], descansando: [], min: 0, max: 0 },
    tema,
  });
  const normal = validarHistoria(h, ctx({ opciones: {} })).join("\n");
  assert.match(normal, /Estos nombres ya salieron en historias recientes: Aries/);
  assert.match(normal, /Leo: shirtText "Leo" tiene que ser una palabra corta en mayúsculas/);
  assert.doesNotMatch(normal, /Aries: shirtText/);
  const horoscopo = validarHistoria(h, ctx({ opciones: { nombresRepetibles: true } })).join("\n");
  assert.doesNotMatch(horoscopo, /ya salieron/);
});

test("las historias nuevas solo tienen personas: ni el schema ofrece animales ni la validación los deja pasar", async () => {
  const { esquemaHistoria } = await import("../lib/catalogos.mjs");
  const cat = await cargarCatalogos();
  const personaje = esquemaHistoria(cat, []).properties.characters.items;
  assert.ok(!("kind" in personaje.properties));
  const temas = await leerTemas();
  assert.doesNotMatch(temas.map((t) => t.texto).join("\n"), /kind "animal"|animal antropom/);
  const h = {
    title: "Otra",
    characters: [
      { id: "ana", name: "Ana", gender: "female", colors: {}, voiceSlot: null, shirtText: "" },
      { id: "gaviota", name: "Gaviota", kind: "animal", gender: "female", colors: {}, voiceSlot: null, shirtText: "" },
    ],
    newBackgrounds: [],
    parts: [],
  };
  const err = validarHistoria(h, {
    cat,
    voces: [],
    partes: { min: 0, max: 5 },
    registro: { stories: [] },
    plan: { disponibles: [], descansando: [], min: 0, max: 0 },
    tema: { opciones: {} },
  }).join("\n");
  assert.match(err, /Gaviota: todos los personajes tienen que ser personas/);
  assert.doesNotMatch(err, /Ana: todos los personajes/);
});
