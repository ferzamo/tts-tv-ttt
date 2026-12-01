import assert from "node:assert/strict";
import { test } from "node:test";
import { marcarParte } from "../marcar-publicada.mjs";
import { sinPreparados } from "../publicar.mjs";
import { glRender } from "../render.mjs";
import { repoDeRemoto } from "../lib/github.mjs";
import { agruparAssets, estaPublicada, leerNombreAsset, nombreAsset, siguienteOrden } from "../lib/pendientes.mjs";
import { conPendientes, entradaRegistro, planificar, planificarVarios } from "../lib/registro.mjs";

const AHORA = Date.parse("2026-12-01T10:00:00Z");

const historia = (id, partes = 3, extra = {}) => ({
  id,
  theme: "telenovela",
  title: `Título ${id}`,
  synopsis: "…",
  tropes: [],
  setting: "…",
  created: "2026-12-01",
  narrator: { voiceId: `narrador-${id}` },
  characters: [{ name: `Ana ${id}` }],
  backgrounds: [],
  parts: Array.from({ length: partes }, (_, i) => ({ part: i + 1 })),
  ...extra,
});

const publicada = (part, at) => ({ part, date: at.slice(0, 10), hora: 8, at });
const enCurso = (id, partes, publicadas) => ({ ...entradaRegistro(historia(id, partes)), published: publicadas });

test("nombres de los assets: orden, historia y parte, y se leen de vuelta", () => {
  const v = { orden: 7, historia: "2026-11-30-la-lavadora-numero-siete", parte: 3 };
  assert.equal(nombreAsset(v, "mp4"), "0007.2026-11-30-la-lavadora-numero-siete.parte-3.mp4");
  assert.deepEqual(leerNombreAsset(nombreAsset(v, "json")), { ...v, ext: "json" });
  assert.equal(leerNombreAsset("notas.txt"), null);
  assert.equal(leerNombreAsset("0007.Mayusculas.parte-3.mp4"), null);
});

test("los vídeos preparados van por orden; un mp4 sin JSON es una subida a medias", () => {
  const a = (name, id = name) => ({ id, name });
  const assets = [
    a("0012.b.parte-1.json"),
    a("0012.b.parte-1.mp4"),
    a("0003.a.parte-2.mp4"),
    a("0003.a.parte-2.json"),
    a("0020.c.parte-1.mp4"),
    a("leeme.txt"),
  ];
  const { videos, incompletos } = agruparAssets(assets);
  assert.deepEqual(videos.map((v) => [v.orden, v.historia, v.parte]), [[3, "a", 2], [12, "b", 1]]);
  assert.equal(videos[0].mp4.name, "0003.a.parte-2.mp4");
  assert.deepEqual(incompletos.map((x) => x.name), ["0020.c.parte-1.mp4"]);
  // El siguiente va detrás de todo, también de lo subido a medias.
  assert.equal(siguienteOrden(assets), 21);
  assert.equal(siguienteOrden([]), 1);
});

test("el registro con los pendientes los cuenta como publicados, también los de historias que aún no están", () => {
  const registro = {
    stories: [enCurso("a", 3, [publicada(1, "2026-11-30T07:00:00Z")]), enCurso("b", 2, [publicada(1, "2026-11-30T11:00:00Z")])],
  };
  const futuro = conPendientes(
    registro,
    [
      { historia: "a", parte: 2 },
      { historia: "nueva", parte: 1 },
      { historia: "b", parte: 2 },
    ],
    new Map([["nueva", historia("nueva", 3, { queued: "2026-11-30T09:00:00Z" })]]),
    AHORA,
  );
  assert.deepEqual(futuro.stories.map((s) => [s.id, s.published.map((p) => p.part), s.status]), [
    ["a", [1, 2], "in-progress"],
    ["b", [1, 2], "finished"],
    ["nueva", [1], "in-progress"],
  ]);
  // Simuladas después de ahora y en el orden de publicación.
  const nueva = futuro.stories[2].published[0];
  assert.ok(Date.parse(nueva.at) > AHORA && Date.parse(nueva.at) < Date.parse(futuro.stories[1].published[1].at));
  // El registro de verdad no se toca.
  assert.equal(registro.stories.length, 2);
  assert.equal(registro.stories[0].published.length, 1);
  // Sin la historia.json de una historia que no está en el registro, no se puede.
  assert.throws(() => conPendientes(registro, [{ historia: "otra", parte: 1 }], new Map(), AHORA), /otra/);
});

test("el plan de varios vídeos sigue los turnos del vídeo diario y empieza historias de la cola", () => {
  const registro = {
    stories: [
      enCurso("a", 3, [publicada(1, "2026-11-30T07:00:00Z")]),
      enCurso("b", 2, [publicada(1, "2026-11-30T11:00:00Z")]),
    ],
  };
  const cola = [historia("c", 2, { queued: "2026-11-30T08:00:00Z" }), historia("d", 2, { queued: "2026-11-30T09:00:00Z" })];
  const { videos, agotada } = planificarVarios(registro, cola, 4, AHORA);
  assert.equal(agotada, false);
  assert.deepEqual(
    videos.map((v) => `${v.historia}${v.parte}${v.nueva ? "*" : ""}`),
    // Hay sitio para 3: empieza c; luego turnos sin repetir la del último vídeo; al acabar b, empieza d.
    ["c1*", "a2", "b2", "d1*"],
  );
  // Al acabar c haría falta otra historia y la cola ya está vacía: el plan para ahí.
  const largo = planificarVarios(registro, cola, 10, AHORA);
  assert.equal(largo.agotada, true);
  assert.deepEqual(largo.videos.map((v) => `${v.historia}${v.parte}`), ["c1", "a2", "b2", "d1", "c2"]);
  // Igual que si cada vídeo se publicara de verdad y se planificara el siguiente.
  assert.equal(planificar(registro).nueva, true);
  assert.equal(registro.stories.length, 2);
});

test("en local no se inventan historias: sin cola, el plan para donde haría falta una nueva", () => {
  const registro = { stories: [enCurso("a", 2, [publicada(1, "2026-11-30T07:00:00Z")])] };
  const { videos, agotada } = planificarVarios(registro, [], 5, AHORA);
  assert.equal(agotada, true);
  assert.deepEqual(videos, []);
});

test("estaPublicada mira la parte de esa historia", () => {
  const registro = { stories: [enCurso("a", 3, [publicada(2, "2026-11-30T07:00:00Z")])] };
  assert.equal(estaPublicada(registro, "a", 2), true);
  assert.equal(estaPublicada(registro, "a", 1), false);
  assert.equal(estaPublicada(registro, "b", 2), false);
});

test("al publicar la primera parte de una historia empezada en local, entra en el registro", async () => {
  const registro = { stories: [enCurso("a", 2, [publicada(1, "2026-11-30T07:00:00Z")])] };
  const ahora = new Date(AHORA);
  const franja = { dia: "2026-12-01", hora: 12 };
  const r = await marcarParte({ registro, id: "nueva", parte: 1, leerHistoria: async () => historia("nueva", 2), ahora, franja, zona: "Europe/Madrid", run: "url" });
  assert.equal(r.nueva, true);
  assert.equal(registro.stories.at(-1).id, "nueva");
  assert.equal(registro.stories.at(-1).status, "in-progress");
  assert.deepEqual(registro.stories.at(-1).published, [{ part: 1, date: "2026-12-01", hora: 12, at: ahora.toISOString(), run: "url" }]);
  // La de una historia que ya estaba: sin leer su historia.json, y la última parte la termina.
  const sinLeer = async () => assert.fail("no hace falta leer la historia");
  const s = await marcarParte({ registro, id: "a", parte: 2, leerHistoria: sinLeer, ahora, franja, zona: "Europe/Madrid" });
  assert.equal(s.nueva, false);
  assert.equal(registro.stories[0].status, "finished");
  // Marcarla otra vez no la duplica.
  assert.equal((await marcarParte({ registro, id: "a", parte: 2, leerHistoria: sinLeer, ahora, franja, zona: "Europe/Madrid" })).yaEstaba, true);
  assert.equal(registro.stories[0].published.length, 2);
});

test("sin vídeos preparados se avisa una vez por franja, y se renderiza según RESPALDO", async () => {
  const avisos = [];
  const avisarFn = async (t) => (avisos.push(t), true);
  const registro = { stories: [] };
  const r1 = await sinPreparados({ registro, respaldo: "renderizar", franjaTexto: "2026-12-01 12", manual: false, avisarFn });
  assert.deepEqual(r1, { renderizar: true, apuntado: true });
  assert.match(avisos[0], /las 12:00 lo genera GitHub Actions/);
  assert.equal(registro.avisos.sinPreparados, "2026-12-01 12");
  // En la misma franja ya no avisa otra vez.
  const r2 = await sinPreparados({ registro, respaldo: "avisar", franjaTexto: "2026-12-01 12", manual: false, avisarFn });
  assert.deepEqual(r2, { renderizar: false, apuntado: false });
  assert.equal(avisos.length, 1);
  // En la siguiente, sí; con "avisar" no se renderiza salvo lanzado a mano.
  assert.equal((await sinPreparados({ registro, respaldo: "avisar", franjaTexto: "2026-12-01 16", manual: false, avisarFn })).renderizar, false);
  assert.match(avisos[1], /no sale hasta que prepares más/);
  assert.equal((await sinPreparados({ registro, respaldo: "avisar", franjaTexto: "", manual: true, avisarFn })).renderizar, true);
  // Si el aviso no se pudo mandar, no se apunta (se reintenta en la siguiente ejecución).
  const sinTelegram = { stories: [] };
  const r3 = await sinPreparados({ registro: sinTelegram, respaldo: "avisar", franjaTexto: "2026-12-02 08", manual: false, avisarFn: async () => false });
  assert.equal(r3.apuntado, false);
  assert.equal(sinTelegram.avisos, undefined);
});

test("en un Mac se renderiza con la GPU (angle); en Actions, lo de Remotion por defecto", () => {
  assert.equal(glRender("darwin", undefined), "angle");
  assert.equal(glRender("linux", undefined), null);
  assert.equal(glRender("linux", " egl "), "egl");
  assert.equal(glRender("darwin", "swangle"), "swangle");
});

test("el repo sale del remoto origin, por https o por ssh", () => {
  assert.equal(repoDeRemoto("https://github.com/ferzamo/tts-tv-ttt"), "ferzamo/tts-tv-ttt");
  assert.equal(repoDeRemoto("https://github.com/ferzamo/tts-tv-ttt.git\n"), "ferzamo/tts-tv-ttt");
  assert.equal(repoDeRemoto("git@github.com:ferzamo/tts-tv-ttt.git"), "ferzamo/tts-tv-ttt");
  assert.equal(repoDeRemoto("https://gitlab.com/x/y"), null);
  assert.equal(repoDeRemoto(null), null);
});
