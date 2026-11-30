import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { esquemaDireccion } from "../direccion.mjs";
import { cargarCatalogos } from "../lib/catalogos.mjs";
import { ARTICULACIONES, siluetaGenerica, tieneBrazos, validarSvgPersonaje } from "../lib/svg.mjs";
import { GESTOS, validarDireccion } from "../lib/validar.mjs";
import { historiaDePrueba } from "./datos.mjs";

const cat = await cargarCatalogos();
const referencia = (id) => fs.readFileSync(new URL(`../../assets/referencia/${id}.svg`, import.meta.url), "utf8");
const fuente = (ruta) => fs.readFileSync(new URL(ruta, import.meta.url), "utf8");

test("los personajes de referencia y la silueta de respaldo tienen brazos articulados", () => {
  for (const id of ["valeria", "sebastian"]) {
    assert.deepEqual(validarSvgPersonaje(referencia(id)), [], id);
    assert.ok(tieneBrazos(referencia(id)), id);
  }
  const silueta = siluetaGenerica({ colors: { skin: "#c98f68", outfit: "#335577" }, gender: "male" });
  assert.deepEqual(validarSvgPersonaje(silueta), []);
  assert.ok(tieneBrazos(silueta));
});

test("el contrato de los brazos: los dos, en su sitio y con su antebrazo dentro", () => {
  const v = referencia("valeria");
  // Sin antebrazo dentro del brazo.
  const sinAntebrazo = v.replace('<g id="antebrazo-der">', '<g id="otro">');
  assert.match(validarSvgPersonaje(sinAntebrazo).join("\n"), /"brazo-der" tiene que llevar dentro <g id="antebrazo-der">/);
  // Solo un brazo.
  const unBrazo = v.replace(/<g id="brazo-der">[\s\S]*?<\/g>\s*<\/g>/, "");
  assert.match(validarSvgPersonaje(unBrazo).join("\n"), /Falta el grupo <g id="brazo-der">/);
  // Los brazos después del pelo de delante.
  const brazos = v.match(/<g id="brazo-izq">[\s\S]*<\/g>\s*(?=<g id="pelo-delante">)/)[0];
  const desordenado = v.replace(brazos, "").replace("</svg>", `${brazos}</svg>`);
  assert.match(validarSvgPersonaje(desordenado).join("\n"), /tienen que ir en este orden: pelo-detras, cuerpo, brazo-izq, brazo-der, pelo-delante/);
  // Sin brazos sigue valiendo (los personajes de antes).
  const sinBrazos = v.replace(/<g id="brazo-izq">[\s\S]*<\/g>\s*(?=<g id="pelo-delante">)/, "");
  assert.deepEqual(validarSvgPersonaje(sinBrazos), []);
  assert.ok(!tieneBrazos(sinBrazos));
});

test("las articulaciones y los gestos coinciden entre los scripts y la plantilla", () => {
  const brazos = fuente("../../src/brazos.ts");
  for (const [lado, j] of Object.entries(ARTICULACIONES)) {
    for (const [nombre, [x, y]] of Object.entries(j)) {
      assert.match(brazos, new RegExp(`${lado}: \\{[^\\n]*${nombre}: \\{ x: ${x}, y: ${y} \\}`), `${lado}.${nombre}`);
    }
  }
  const gestosTs = JSON.parse(brazos.match(/export const GESTOS = (\[[^\]]*\])/)[1]);
  assert.deepEqual([...GESTOS].sort(), [...gestosTs].sort());
  for (const g of GESTOS) assert.ok(cat.lineActions.includes(g), `${g} no está en catalogos.json`);
  for (const g of GESTOS) assert.match(fuente("../../src/actuacion.ts"), new RegExp(`case "${g}":`), `${g} no está en actuacion.ts`);
});

test("solo los personajes con brazos articulados hacen gestos", () => {
  const h = historiaDePrueba();
  const parte = h.parts[0];
  // Escena 4: Valeria y Sebastián.
  parte.scenes[3].lines[0].action = { character: "valeria", action: "point", target: "sebastian" };
  parte.scenes[3].lines[1].action = { character: "sebastian", action: "cover-face", target: null };
  // Escena 5: Valeria saca una carta y después quiere ponerse las manos en la cintura.
  parte.scenes[4].lines[0].prop = { character: "valeria", item: "letter" };
  parte.scenes[4].lines[1].action = { character: "valeria", action: "hands-on-hips", target: null };
  const err = validarDireccion(parte, cat, { conBrazos: ["valeria"] }).join("\n");
  assert.match(err, /Escena 4, línea 2: sebastian no tiene brazos articulados: no puede hacer el gesto "cover-face"/);
  assert.doesNotMatch(err, /Escena 4, línea 1/);
  assert.match(err, /Escena 5, línea 2: valeria tiene un objeto en la mano: no puede hacer el gesto "hands-on-hips"/);
  // En las historias sin brazos articulados ni se ofrecen.
  const sin = esquemaDireccion(cat, ["valeria"], { gestos: false }).properties.scenes.items.properties.lines.items.properties.action.enum;
  const con = esquemaDireccion(cat, ["valeria"]).properties.scenes.items.properties.lines.items.properties.action.enum;
  for (const g of GESTOS) {
    assert.ok(!sin.includes(g));
    assert.ok(con.includes(g));
  }
});
