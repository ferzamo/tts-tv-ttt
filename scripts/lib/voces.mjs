// Catálogo de voces (voces.json) y sorteo del narrador y de las voces candidatas
// de cada historia. Todo se decide al crear la historia y se copia en historia.json,
// así el narrador y cada personaje suenan igual en todos los capítulos.
import { leerJSON } from "./archivos.mjs";
import { VOCES } from "./rutas.mjs";

/** Cuántas voces de cada género se ofrecen a Claude para el reparto de una historia. */
export const CANDIDATAS_POR_GENERO = 5;

export const cargarVoces = async () => {
  const v = await leerJSON(VOCES);
  const validas = (lista) => (lista ?? []).filter((x) => typeof x.voice_id === "string" && x.voice_id.trim());
  const voces = { narrators: validas(v.narrators), voices: validas(v.voices) };
  if (!voces.narrators.length) throw new Error("voces.json no tiene ningún narrador");
  return voces;
};

/** "F"/"M" del catálogo → "female"/"male" de historia.json (null si no se sabe). */
export const generoDe = (voz) => (voz.gender === "F" ? "female" : voz.gender === "M" ? "male" : null);

export const barajar = (lista, azar = Math.random) => {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Narrador al azar, distinto del de la historia anterior si hay más de uno. */
/**
 * Narrador al azar. `evitar`: un id o una lista; el primero es el de la historia anterior, que
 * nunca se repite si hay otro; los demás (los de las historias en curso) se evitan si se puede.
 */
export const elegirNarrador = (voces, evitar, azar = Math.random) => {
  const lista = [evitar].flat().filter(Boolean);
  const [anterior] = [evitar].flat();
  const sinNinguno = voces.narrators.filter((n) => !lista.includes(n.voice_id));
  const sinAnterior = voces.narrators.filter((n) => n.voice_id !== anterior);
  const posibles = sinNinguno.length ? sinNinguno : sinAnterior.length ? sinAnterior : voces.narrators;
  return posibles[Math.floor(azar() * posibles.length)];
};

/**
 * Voces candidatas al azar para el reparto: hasta CANDIDATAS_POR_GENERO de cada género
 * (las de género desconocido cuentan para cualquiera), barajadas y etiquetadas VOZ_1, VOZ_2…
 */
export const elegirCandidatas = (voces, azar = Math.random, porGenero = CANDIDATAS_POR_GENERO) => {
  const elegidas = [];
  const cupo = { F: 0, M: 0 };
  for (const v of barajar(voces.voices, azar)) {
    if (v.gender === "F" || v.gender === "M") {
      if (cupo[v.gender] >= porGenero) continue;
      cupo[v.gender]++;
    } else if (elegidas.length >= porGenero * 2) continue;
    elegidas.push(v);
  }
  return barajar(elegidas, azar).map((v, i) => ({
    slot: `VOZ_${i + 1}`,
    id: v.voice_id,
    nombre: v.name,
    genero: generoDe(v),
    perfil: describir(v),
  }));
};

/** Texto de una voz para el prompt de reparto. */
export const describir = (v) =>
  [
    v.name,
    v.gender === "F" ? "mujer" : v.gender === "M" ? "hombre" : null,
    v.accent ? `acento ${v.accent}` : null,
    v.profile,
  ]
    .filter(Boolean)
    .join(" · ");
