import assert from "node:assert/strict";
import { test } from "node:test";
import { aplicarDireccion, esquemaDireccion, faltaDireccion, quitarDireccion } from "../direccion.mjs";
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

const vacia = () => ({
  action: "none", actor: "", target: "", prop: "none", propCharacter: "", reaction: "none", reactor: "", shot: "master", shotCharacter: "",
});

test("la dirección (en formato plano) se completa sin tocar lo que la parte ya tenía", () => {
  const parte = nueva();
  assert.ok(faltaDireccion(parte));
  // Una línea ya dirigida (de antes de las reacciones): su acción se respeta.
  parte.scenes[3].lines[0].action = { character: "valeria", action: "tremble", target: null };
  parte.scenes[3].lines[0].prop = null;
  const direccion = {
    scenes: parte.scenes.map((e) => ({ transition: "auto", front: "", back: "", lines: e.lines.map(vacia) })),
  };
  direccion.scenes[2].transition = "flash";
  direccion.scenes[1].front = "valeria";
  direccion.scenes[3].lines[0] = {
    ...vacia(),
    action: "step-back",
    actor: "valeria",
    target: "sebastian",
    reaction: "surprised",
    reactor: "sebastian",
  };
  direccion.scenes[4].lines[1] = { ...vacia(), prop: "ring", propCharacter: "valeria" };
  const dirigida = aplicarDireccion(parte, direccion);
  assert.equal(dirigida.scenes[3].lines[0].action.action, "tremble");
  assert.deepEqual(dirigida.scenes[3].lines[0].reaction, { character: "sebastian", expression: "surprised" });
  assert.deepEqual(dirigida.scenes[4].lines[1].prop, { character: "valeria", item: "ring" });
  assert.equal(dirigida.scenes[0].lines[0].action, null);
  assert.equal(dirigida.scenes[2].transition, "flash");
  assert.equal(dirigida.scenes[0].transition, null); // auto
  assert.deepEqual(dirigida.scenes[1].characters.map((c) => c.depth), ["front", "normal"]);
  assert.equal(dirigida.scenes[3].lines[0].text, parte.scenes[3].lines[0].text);
  assert.ok(!faltaDireccion(dirigida));
  assert.deepEqual(validarDireccion(dirigida, cat), []);
  // Una acción sin actor no pasa la validación.
  direccion.scenes[0].lines[0] = { ...vacia(), action: "nod" };
  const mal = aplicarDireccion(nueva(), direccion);
  assert.match(validarDireccion(mal, cat).join("\n"), /Escena 1, línea 1: la acción es de ""/);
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

/** Cuántas alternativas (anyOf) y objetos tiene un schema: lo que más agranda la gramática compilada. */
const complejidad = (n) => {
  if (Array.isArray(n)) return n.reduce((a, x) => { const c = complejidad(x); return { anyOf: a.anyOf + c.anyOf, objetos: a.objetos + c.objetos }; }, { anyOf: 0, objetos: 0 });
  if (!n || typeof n !== "object") return { anyOf: 0, objetos: 0 };
  let res = { anyOf: n.anyOf ? 1 : 0, objetos: n.type === "object" ? 1 : 0 };
  for (const v of Object.values(n)) {
    const c = complejidad(v);
    res = { anyOf: res.anyOf + c.anyOf, objetos: res.objetos + c.objetos };
  }
  return res;
};

test("los schemas no crecen: la API rechaza gramáticas demasiado grandes", async () => {
  const { esquemaHistoria, esquemaParte } = await import("../lib/catalogos.mjs");
  // La historia vuelve a ser la que funcionaba: las líneas solo llevan quién habla, el texto y la expresión.
  const linea = esquemaParte(cat).properties.scenes.items.properties.lines.items;
  assert.deepEqual(linea.required, ["speaker", "text", "expression"]);
  const escena = esquemaParte(cat).properties.scenes.items;
  assert.ok(!escena.required.includes("transition"));
  assert.ok(!("depth" in escena.properties.characters.items.properties));
  const h = complejidad(esquemaHistoria(cat, ["VOZ_1", "VOZ_2"]));
  assert.ok(h.anyOf <= 3 && h.objetos <= 8, `schema de la historia: ${JSON.stringify(h)}`);
  // La dirección es plana: ni un anyOf, y solo los objetos imprescindibles.
  const d = esquemaDireccion(cat, ["valeria", "sebastian"]);
  assert.deepEqual(complejidad(d), { anyOf: 0, objetos: 3 });
  const lineaD = d.properties.scenes.items.properties.lines.items.properties;
  assert.deepEqual(lineaD.action.enum, ["none", ...cat.lineActions]);
  assert.deepEqual(lineaD.prop.enum, ["none", ...cat.props]);
  assert.deepEqual(lineaD.actor.enum, ["", "valeria", "sebastian"]);
  assert.deepEqual(lineaD.shot.enum, cat.shots);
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

test("el plano de cada línea: primer plano, detalle o conjunto", () => {
  const parte = nueva();
  const direccion = {
    scenes: parte.scenes.map((e) => ({ transition: "auto", front: "", back: "", lines: e.lines.map(vacia) })),
  };
  // Escena 4: Valeria y Sebastián discuten; plano y contraplano.
  direccion.scenes[3].lines[0] = { ...vacia(), shot: "close-up" }; // sin personaje: el de quien habla
  direccion.scenes[3].lines[1] = { ...vacia(), shot: "close-up", shotCharacter: "valeria" }; // ella escucha
  // Escena 5: Valeria saca una carta y se ve en detalle.
  direccion.scenes[4].lines[0] = { ...vacia(), prop: "letter", propCharacter: "valeria", shot: "detail", shotCharacter: "valeria" };
  direccion.scenes[4].lines[1] = { ...vacia(), shot: "detail" }; // la misma carta, que sigue en su mano
  const dirigida = aplicarDireccion(parte, direccion);
  assert.deepEqual(dirigida.scenes[0].lines[0].shot, { type: "master", character: null });
  assert.deepEqual(dirigida.scenes[3].lines[0].shot, { type: "close-up", character: "valeria" });
  assert.deepEqual(dirigida.scenes[3].lines[1].shot, { type: "close-up", character: "valeria" });
  assert.deepEqual(dirigida.scenes[4].lines[0].shot, { type: "detail", character: "valeria" });
  assert.deepEqual(dirigida.scenes[4].lines[1].shot, { type: "detail", character: null });
  assert.deepEqual(validarDireccion(dirigida, cat), []);

  // Partes dirigidas antes de que existieran los planos: les falta dirección (solo se completa el plano).
  const antigua = structuredClone(dirigida);
  for (const e of antigua.scenes) for (const l of e.lines) delete l.shot;
  antigua.scenes[3].lines[0].action = { character: "valeria", action: "tremble", target: null };
  assert.ok(faltaDireccion(antigua));
  const completada = aplicarDireccion(antigua, direccion);
  assert.equal(completada.scenes[3].lines[0].action.action, "tremble");
  assert.deepEqual(completada.scenes[3].lines[0].shot, { type: "close-up", character: "valeria" });
  assert.ok(!faltaDireccion(completada));
});

test("planos que no se pueden ver", () => {
  const h = historiaDePrueba();
  const parte = h.parts[0];
  // Escena 2: Valeria de espaldas en primer plano; Sebastián entra en la línea 2.
  parte.scenes[1].characters[0].depth = "front";
  parte.scenes[1].lines[0].shot = { type: "close-up", character: "valeria" };
  parte.scenes[1].lines[1].action = { character: "sebastian", action: "enter", target: null };
  parte.scenes[1].lines[0].reaction = null;
  parte.scenes[1].lines[0].action = null;
  // Escena 1: un detalle sin objeto, un primer plano sin personaje y un plano inventado.
  parte.scenes[0].lines[0].shot = { type: "detail", character: null };
  parte.scenes[0].lines[1].shot = { type: "close-up", character: null };
  // Escena 4: primer plano de alguien que no está y un plano que no existe.
  parte.scenes[3].lines[0].shot = { type: "close-up", character: "camila" };
  parte.scenes[3].lines[1].shot = { type: "wide", character: null };
  // Escena 3: primer plano de Sebastián antes de que entre.
  parte.scenes[2].lines[1].action = { character: "sebastian", action: "appear", target: null };
  parte.scenes[2].characters[1].action = "idle";
  parte.scenes[2].lines[0].shot = { type: "close-up", character: "sebastian" };
  const err = validarParte(parte, ctxParte(h)).join("\n");
  assert.match(err, /escena 2, línea 1: close-up de valeria, que está en front/);
  assert.match(err, /escena 1, línea 1: detail necesita un objeto/);
  assert.match(err, /escena 1, línea 2: close-up necesita shotCharacter/);
  assert.match(err, /escena 4, línea 1: el plano es de "camila", que no está en la escena/);
  assert.match(err, /escena 4, línea 2: el plano "wide" no existe/);
  assert.match(err, /escena 3, línea 1: el plano es de sebastian, que todavía no ha entrado/);
});

test("quitarDireccion deja la parte como la escribió el guion, lista para dirigirla de nuevo", () => {
  const parte = nueva();
  const direccion = {
    scenes: parte.scenes.map((e) => ({ transition: "flash", front: "", back: "", lines: e.lines.map(vacia) })),
  };
  direccion.scenes[1].front = "valeria";
  const dirigida = aplicarDireccion(parte, direccion);
  assert.ok(!faltaDireccion(dirigida));
  const limpia = quitarDireccion(dirigida);
  assert.deepEqual(limpia, parte);
  assert.ok(faltaDireccion(limpia));
});
