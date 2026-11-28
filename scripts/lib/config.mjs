// Toda la configuración sale de process.env (en local, de .env con --env-file;
// en GitHub Actions, de los secrets y variables que pone el workflow).

export const RANURAS_VOZ = ["VOZ_1", "VOZ_2", "VOZ_3", "VOZ_4", "VOZ_5"];

const texto = (nombre) => (process.env[nombre] ?? "").trim();

const entero = (nombre, porDefecto, min, max) => {
  const v = texto(nombre);
  if (!v) return porDefecto;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${nombre} tiene que ser un entero entre ${min} y ${max} (vale "${v}")`);
  }
  return n;
};

export const exigir = (nombre) => {
  const v = texto(nombre);
  if (!v) throw new Error(`Falta la variable ${nombre} (en .env o en los secrets de GitHub)`);
  return v;
};

/** Voces de personaje configuradas (las vacías no se usan). */
export const vocesPersonaje = () =>
  RANURAS_VOZ.map((slot) => ({
    slot,
    id: texto(`ELEVENLABS_${slot}`),
    perfil: texto(`ELEVENLABS_${slot}_PERFIL`),
  })).filter((v) => v.id);

export const configElevenLabs = () => ({
  apiKey: exigir("ELEVENLABS_API_KEY"),
  modelo: texto("ELEVENLABS_MODEL_ID") || "eleven_multilingual_v2",
  narrador: exigir("ELEVENLABS_VOZ_NARRADOR"),
});

export const configPartes = () => {
  const min = entero("PARTES_MIN", 2, 1, 20);
  const max = entero("PARTES_MAX", 6, 1, 20);
  if (min > max) throw new Error(`PARTES_MIN (${min}) no puede ser mayor que PARTES_MAX (${max})`);
  return { min, max };
};

export const configHorario = () => ({
  hora: entero("HORA_GENERACION", 9, 0, 23),
  zona: texto("ZONA_HORARIA") || "Europe/Madrid",
});
