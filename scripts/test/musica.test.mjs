import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { cargarCatalogos, cargarMusica, esquemaParte } from "../lib/catalogos.mjs";
import { colocarMusica, elegirMusica } from "../lib/props.mjs";
import { DIR_MUSICA } from "../lib/rutas.mjs";
import { validarParte } from "../lib/validar.mjs";
import { historiaDePrueba } from "./datos.mjs";

const AMBIENTES = ["romance", "tristeza", "emocion", "tension", "misterio", "amenaza", "esperanza", "alegria", "elegancia", "latina"];

test("cada pista del catálogo tiene su mp3 y cada mp3 está en el catálogo", async () => {
  const musica = await cargarMusica();
  assert.ok(musica.length >= 20);
  const ids = musica.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length, "ids repetidos");
  const mp3 = fs.readdirSync(DIR_MUSICA).filter((f) => f.endsWith(".mp3")).map((f) => f.slice(0, -4));
  assert.deepEqual([...mp3].sort(), [...ids].sort());
  for (const m of musica) {
    assert.match(m.id, /^[a-z0-9][a-z0-9-]*$/);
    assert.ok(AMBIENTES.includes(m.mood), `${m.id}: ambiente desconocido "${m.mood}"`);
    assert.ok(m.description?.trim(), `${m.id}: falta la descripción`);
    assert.ok(m.title?.trim(), `${m.id}: falta el título original`);
    if (m.ending !== undefined) assert.ok(m.ending > 60 && m.ending < 110, `${m.id}: "ending" fuera de rango`);
  }
});

test("la música empieza con el vídeo y el final propio de una pista cae donde acaba la última frase", () => {
  // Sobra pista: se salta el principio.
  assert.deepEqual(colocarMusica({ id: "a", ending: 99 }, 91.5), { desde: 7.5, repetir: false, relevo: null });
  // Falta pista: suena desde el principio y un relevo adelantado 5,65 s llega a su final en el cierre.
  const { desde, relevo } = colocarMusica({ id: "a", ending: 90 }, 95.65);
  assert.equal(desde, 0);
  assert.equal(relevo.en, 17.65);
  assert.equal(relevo.desde, 12);
  const segundoDePistaAlAcabarLaVoz = relevo.desde + (95.65 - relevo.en);
  assert.ok(Math.abs(segundoDePistaAlAcabarLaVoz - 90) < 0.01, "el relevo llega a su final cuando acaba la voz");
  // Recortada a 110 s, sin final propio: desde el principio y repitiéndose si hace falta.
  assert.deepEqual(colocarMusica({ id: "b" }, 97.7), { desde: 0, repetir: true, relevo: null });
});

test("se usa la música que eligió Claude y, si falta, una fija por historia y parte", () => {
  const catalogo = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const h = { id: "2026-11-28-prueba" };
  assert.equal(elegirMusica(catalogo, h, { part: 1, music: "b" }), "b");
  const sinMusica = elegirMusica(catalogo, h, { part: 2 });
  assert.ok(["a", "b", "c"].includes(sinMusica));
  assert.equal(elegirMusica(catalogo, h, { part: 2 }), sinMusica, "tiene que ser siempre la misma");
  assert.ok(["a", "b", "c"].includes(elegirMusica(catalogo, h, { part: 3, music: "ya-no-existe" })));
  assert.equal(elegirMusica([], h, { part: 1, music: "a" }), null);
});

test("el schema obliga a elegir una pista del catálogo y la validación rechaza las que no están", async () => {
  const cat = await cargarCatalogos();
  const music = esquemaParte(cat).properties.music;
  assert.deepEqual(music.enum, cat.musica.map((m) => m.id));
  assert.ok(esquemaParte(cat).required.includes("music"));

  const h = historiaDePrueba();
  const ctx = {
    cat,
    fondos: new Set(["iglesia", "salon-mansion"]),
    personajes: new Map(h.characters.map((c) => [c.id, c])),
    numero: 1,
    total: 1,
  };
  const parte = h.parts[0];
  assert.deepEqual(validarParte({ ...parte, music: cat.musica[0].id }, ctx), []);
  assert.deepEqual(validarParte(parte, ctx), [], "las partes de antes de la música no llevan music");
  assert.ok(validarParte({ ...parte, music: "inventada" }, ctx).some((e) => e.includes('la música "inventada"')));
});
