import assert from "node:assert/strict";
import { test } from "node:test";
import { aplicarDireccion, faltaDireccion } from "../direccion.mjs";
import { cargarCatalogos } from "../lib/catalogos.mjs";
import { validarDireccion, validarParte } from "../lib/validar.mjs";
import { historiaDePrueba } from "./datos.mjs";

const cat = await cargarCatalogos();
const nueva = () => structuredClone(historiaDePrueba().parts[0]);
const ctxParte = (h) => ({
  cat,
  fondos: new Set(["iglesia", "salon-mansion"]),
  personajes: new Map(h.characters.map((c) => [c.id, c])),
  numero: 1,
  total: 1,
});

test("a las partes antiguas se les completa la dirección sin tocar lo que ya tenían", () => {
  const parte = nueva();
  assert.ok(faltaDireccion(parte));
  // Una línea ya dirigida (de antes de las reacciones): su acción se respeta.
  parte.scenes[3].lines[0].action = { character: "valeria", action: "tremble", target: null };
  parte.scenes[3].lines[0].prop = null;
  const direccion = {
    scenes: parte.scenes.map(() => ({ transition: null, lines: [] })),
  };
  parte.scenes.forEach((e, i) => {
    direccion.scenes[i].lines = e.lines.map(() => ({ action: null, prop: null, reaction: null }));
  });
  direccion.scenes[2].transition = "flash";
  direccion.scenes[3].lines[0] = {
    action: { character: "valeria", action: "step-back", target: "sebastian" },
    prop: null,
    reaction: { character: "sebastian", expression: "surprised" },
  };
  const dirigida = aplicarDireccion(parte, direccion);
  assert.equal(dirigida.scenes[3].lines[0].action.action, "tremble");
  assert.equal(dirigida.scenes[3].lines[0].reaction.expression, "surprised");
  assert.equal(dirigida.scenes[2].transition, "flash");
  assert.equal(dirigida.scenes[3].lines[0].text, parte.scenes[3].lines[0].text);
  assert.ok(!faltaDireccion(dirigida));
  assert.deepEqual(validarDireccion(dirigida, cat), []);
  // Si no cuadran escenas o líneas, no se aplica.
  assert.equal(aplicarDireccion(parte, { scenes: direccion.scenes.slice(1) }), null);
  direccion.scenes[0].lines.pop();
  assert.equal(aplicarDireccion(parte, direccion), null);
});

test("las acciones y objetos de línea tienen que ser de personajes de la escena", () => {
  const h = historiaDePrueba();
  const parte = h.parts[0];
  // Escena 1: solo está Valeria.
  parte.scenes[0].lines[0].action = { character: "sebastian", action: "nod", target: null };
  parte.scenes[0].lines[1].action = { character: "valeria", action: "hug", target: null };
  parte.scenes[1].lines[0].prop = { character: "valeria", item: "ring" };
  parte.scenes[1].lines[1].action = { character: "sebastian", action: "kiss", target: "sebastian" };
  parte.scenes[3].lines[0].prop = { character: "camila", item: "letter" };
  const err = validarParte(parte, ctxParte(h)).join("\n");
  assert.match(err, /escena 1, línea 1: la acción es de "sebastian", que no está en la escena/);
  assert.match(err, /escena 1, línea 2: "hug" necesita otro personaje/);
  assert.match(err, /escena 2, línea 2: "kiss" no puede ir dirigida a quien la hace/);
  assert.match(err, /escena 4, línea 1: el objeto lo saca "camila"/);
  assert.doesNotMatch(err, /escena 2, línea 1/);
});

test("cada objeto y acción de línea del catálogo es distinto y el schema los admite", async () => {
  const { esquemaParte } = await import("../lib/catalogos.mjs");
  const linea = esquemaParte(cat).properties.scenes.items.properties.lines.items;
  assert.deepEqual(linea.required, ["speaker", "text", "expression", "action", "prop", "reaction"]);
  const escena = esquemaParte(cat).properties.scenes.items;
  assert.ok(escena.required.includes("transition"));
  assert.deepEqual(escena.properties.characters.items.properties.depth.enum, cat.depths);
  assert.deepEqual(linea.properties.action.anyOf[0].properties.action.enum, cat.lineActions);
  assert.deepEqual(linea.properties.prop.anyOf[0].properties.item.enum, cat.props);
  assert.equal(new Set(cat.lineActions).size, cat.lineActions.length);
});

test("reacciones, profundidad y entradas a mitad de escena", () => {
  const h = historiaDePrueba();
  const parte = h.parts[0];
  // Escena 2: Valeria (left) y Sebastián (right).
  parte.scenes[1].lines[1].reaction = { character: "sebastian", expression: "sad" }; // habla él mismo
  parte.scenes[1].characters[0].depth = "front";
  parte.scenes[1].lines[0].reaction = { character: "valeria", expression: "sad" }; // está de espaldas
  // Escena 4: Sebastián entra en la línea 2, pero ya reacciona en la 1.
  parte.scenes[3].lines[1].action = { character: "sebastian", action: "enter", target: null };
  parte.scenes[3].lines[0].reaction = { character: "sebastian", expression: "surprised" };
  // Escena 6: todos al fondo y una transición inventada.
  parte.scenes[5].characters.forEach((c) => (c.depth = "back"));
  parte.scenes[5].transition = "zoom";
  const err = validarParte(parte, ctxParte(h)).join("\n");
  assert.match(err, /escena 2, línea 2: la reacción es de quien escucha/);
  assert.match(err, /escena 2, línea 1: valeria está en primer plano y de espaldas/);
  assert.match(err, /escena 4, línea 1: sebastian reacciona antes de entrar/);
  assert.doesNotMatch(err, /escena 4, línea 2/); // habla en la misma línea en la que entra: vale
  assert.match(err, /escena 6: no pueden estar todos al fondo/);
  assert.match(err, /escena 6: la transición "zoom" no existe/);
});
