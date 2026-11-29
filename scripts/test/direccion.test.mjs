import assert from "node:assert/strict";
import { test } from "node:test";
import { aplicarDireccion, sinDireccion } from "../direccion.mjs";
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

test("las partes sin acciones por línea se reconocen y se pueden dirigir", () => {
  const parte = nueva();
  assert.ok(sinDireccion(parte));
  const direccion = {
    scenes: parte.scenes.map((e) => ({ lines: e.lines.map(() => ({ action: null, prop: null })) })),
  };
  direccion.scenes[3].lines[0] = { action: { character: "valeria", action: "step-back", target: "sebastian" }, prop: null };
  const dirigida = aplicarDireccion(parte, direccion);
  assert.equal(dirigida.scenes[3].lines[0].action.action, "step-back");
  assert.equal(dirigida.scenes[3].lines[0].text, parte.scenes[3].lines[0].text);
  assert.ok(!sinDireccion(dirigida));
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
  assert.deepEqual(linea.required, ["speaker", "text", "expression", "action", "prop"]);
  assert.deepEqual(linea.properties.action.anyOf[0].properties.action.enum, cat.lineActions);
  assert.deepEqual(linea.properties.prop.anyOf[0].properties.item.enum, cat.props);
  assert.equal(new Set(cat.lineActions).size, cat.lineActions.length);
});
