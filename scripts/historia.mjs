// Claude → historias/<id>/historia.json (+ comprobación de no repetir y alargado de partes cortas).
//
// Uso en local (gasta créditos de Claude):
//   node --env-file=.env scripts/historia.mjs            inventa una historia y la muestra (no guarda nada)
import path from "node:path";
import { escribirJSON, existe } from "./lib/archivos.mjs";
import { cargarCatalogos, esquemaHistoria, esquemaParte } from "./lib/catalogos.mjs";
import { pedir } from "./lib/claude.mjs";
import { configElevenLabs, configHorario, configPartes, modeloVoz } from "./lib/config.mjs";
import { ETIQUETAS_SUGERIDAS, admiteEtiquetas } from "./lib/etiquetas.mjs";
import { fechaLocal } from "./lib/dia.mjs";
import { describirVoz } from "./lib/elevenlabs.mjs";
import { PALABRAS_MAX, PALABRAS_MIN, contarPalabras } from "./lib/guion.mjs";
import { entradaRegistro, guardarRegistro, historiasEnCurso, historiasVigentes, leerRegistro } from "./lib/registro.mjs";
import { dirHistoria, esPrincipal } from "./lib/rutas.mjs";
import { DESCANSO_HISTORIAS, fondosRecientes, planFondos } from "./lib/rotacion.mjs";
import { cargarVoces, elegirCandidatas, elegirNarrador } from "./lib/voces.mjs";
import { elegirTema, idTema, leerTemas, temaDe } from "./lib/temas.mjs";
import { PALABRAS_DURO_MAX, slug, validarHistoria, validarParte } from "./lib/validar.mjs";

const REINTENTOS = 2;
const OBJETIVO_PALABRAS = `entre ${PALABRAS_MIN + 15} y ${PALABRAS_MAX - 5}`;

const describirAcciones = `
  - idle: quieto (lo normal).
  - enter-left / enter-right: entra por ese lado al empezar la escena.
  - exit-left / exit-right: se va por ese lado al final de la escena.
  - shake: tiembla de rabia o de impacto cuando empieza a hablar (o al empezar la escena si no habla).
  - turn-away: da la espalda después de su última línea.
  - approach: se acerca a cámara al empezar la escena.
  - hug: abraza al personaje más cercano.
  - slap: da una bofetada al personaje más cercano mientras dice su primera línea. Solo en momentos culminantes.`;

export const promptSistema = ({ cat, voces, partes, narrador, plan, tema }) => `Eres la guionista principal de una serie de historias animadas para TikTok. Cada historia se publica por capítulos, varios vídeos verticales al día, con un narrador y voces para algunos personajes. Inventas la historia completa, de principio a fin, y escribes el guion de todas sus partes. Nadie va a revisar ni elegir nada: lo que escribas se produce tal cual, así que tiene que estar listo para publicar.

## Tema de esta historia: ${tema.nombre}
${tema.texto}

## Público y lenguaje
- Público: chicas jóvenes que ven TikTok durante el día. Cada vídeo tiene que engancharlas en los 2 primeros segundos y dejarlas con ganas de ver la siguiente parte. Ritmo de storytime de TikTok.
- Español neutro, que se entienda igual en España que en Latinoamérica: nada de modismos de un solo país.
- tropes: los recursos del tema que combina la historia.

## Historias simples
Se ven en el metro, en el sofá o entre dos cosas, con media atención: cada parte se tiene que entender a la primera aunque te pierdas una frase, como los storytime dramáticos que se hacen virales en TikTok.
- Una premisa que se cuenta en una frase y un solo conflicto principal. Nada de subtramas, condiciones legales, planes en varias fases ni misterios que haya que ir atando: si para entenderla hay que explicar cómo funciona algo, es demasiado complicada.
- Pocos personajes (con 3 o 4 basta), cada uno con un papel que se entiende al verlo: la protagonista, el novio, la mejor amiga, la suegra, el jefe…
- Lugares genéricos que cualquiera reconoce (una mansión, la oficina, una boda, el hospital, un restaurante, un piso compartido…). El país, la ciudad o el barrio dan igual y casi nunca hace falta decirlos: nada de datos locales ni de contexto que no cambie la historia.
- Poca explicación: el narrador cuenta lo que pasa, no los antecedentes ni los porqués. Frases cortas y directas, giros claros y exagerados, momentos que se entienden solos ("Abrió la puerta... y era su marido. Con su hermana.").
- Personajes y emociones de trazo grueso: la villana se nota que es villana, la buena es buena, y cada parte tiene un momento fuerte.

## Límites, para que TikTok no limite el alcance
- Los personajes humanos son adultos (18 años o más) y su edad aparece en la descripción.
- Nada de sexo explícito, violencia gráfica, autolesiones ni drogas. Nada de personas, marcas, series o telenovelas reales.
- Sí caben besos, celos, bofetadas de telenovela, gritos y lágrimas.
- Nada interactivo: ni preguntas al espectador, ni "comenta", ni "sígueme", ni opciones al final. Tú decides la historia entera.

## Estructura
- Entre ${partes.min} y ${partes.max} partes. Tú decides cuántas según la cantidad de trama: no rellenes para llegar a más ni aprietes para hacer menos.
- Cada parte es un vídeo de unos 80 segundos: entre 6 y 10 escenas, con 2 a 4 líneas cada una, y ${OBJETIVO_PALABRAS} palabras en total contando hook, recap y todas las líneas. Cuenta las palabras de cada parte antes de responder: con menos de ${PALABRAS_MIN} el vídeo se queda corto y con más de ${PALABRAS_MAX} se hace largo.
- hook: la primera frase de la parte, que aparece en grande en pantalla y es lo primero que se oye. Corta (máximo 14 palabras) e impactante, que enganche en 2 segundos. Por ejemplo: "Mi mejor amiga llevaba MI vestido de novia."
- Todo lo que no dicen los personajes (hook, recap y líneas "narrator") lo lee ${narrador?.gender === "female" ? "una narradora" : narrador?.gender === "male" ? "un narrador" : "una voz de narrador"}. Si una de esas frases va en primera persona, que concuerde con ese género; si no, usa la tercera persona.
- recap: en la parte 1 es "". Desde la parte 2, una frase corta (máximo 20 palabras) que resume lo anterior para quien llega nuevo.
- Todas las partes menos la última terminan en suspense, con un giro o una revelación. La última cierra la historia de forma satisfactoria.
- Mezcla narración y diálogo: el narrador cuenta en tercera persona con ritmo de storytime; los personajes con voz dicen frases cortas y dramáticas (máximo 15 palabras por línea).
- Escribe para leer en voz alta: sin emojis, sin abreviaturas, sin acotaciones entre paréntesis ni asteriscos. Los puntos suspensivos y las exclamaciones ayudan a la interpretación.${
  admiteEtiquetas(modeloVoz())
    ? `
- Etiquetas de interpretación: en hook, recap y líneas puedes poner indicaciones en inglés y en minúsculas entre corchetes, que la voz interpreta sin leerlas: ${ETIQUETAS_SUGERIDAS.map((e) => `[${e}]`).join(", ")}… Van justo antes del fragmento al que afectan ("¡Eres un mentiroso! [crying] Me robaste cinco años."). Úsalas en los momentos fuertes, como mucho 2 por línea y no en todas las líneas: el narrador casi siempre sin ellas, salvo para susurrar un secreto o un remate. No cuentan como palabras y nunca van en caption. Las líneas de personaje sin etiqueta reciben una automática según su expression.`
    : ""
}
- caption: la descripción para publicar esa parte en TikTok: una frase intrigante, "Parte X/N" y de 3 a 5 hashtags (los que diga el tema). Sin preguntas al espectador.

## Personajes
- Entre 2 y 5 personajes. id: slug en minúsculas sin acentos (p. ej. "valeria", "don-ernesto").
- Todos los personajes son personas. Nada de animales (ni mascotas que hablen, ni animales antropomórficos), objetos con cara ni criaturas como personajes, diga lo que diga el tema: un animal o un objeto puede aparecer en la narración ("una gaviota le robó el bocadillo"), pero nunca está en characters, en escena ni hablando.
- description: su papel y un retrato para el ilustrador, que los dibuja de cintura para arriba mirando a cámara: edad, complexión, tono de piel, peinado y color de pelo, ropa y un accesorio distintivo. Que se distingan bien entre sí de un vistazo (pelo, colores de la ropa).
- colors: colores hex (#rrggbb) coherentes con la descripción.
- shirtText: texto corto en mayúsculas (máximo 12 letras) que el programa escribe en el pecho de su camiseta, solo si el tema lo pide; si no, "".
- voiceSlot: ${
  voces.length
    ? `para esta historia hay estas voces de personaje:\n${voces.map((v) => `  - ${v.slot}: ${v.perfil}`).join("\n")}\n  Asigna cada voz a como mucho un personaje de su mismo género, al que mejor encaje por edad y carácter; los personajes con más diálogo deben tener voz. Los acentos se pueden mezclar (de España y de Latinoamérica en la misma historia): elige por la edad y el carácter, no por el país.`
    : "no hay voces de personaje: todos llevan voiceSlot null."
}
- Los personajes sin voz (voiceSlot null) no hablan en directo: lo que dicen lo cuenta el narrador en estilo indirecto ("Camila le juró que no sabía nada").
- speaker de cada línea: "narrator" o el id de un personaje con voz que esté en esa escena.

## Puesta en escena
- Lugares: entre 3 y 5 lugares distintos en toda la historia, como en una serie que vuelve una y otra vez a sus decorados.
- background: un fondo del catálogo disponible o uno de los que crees en newBackgrounds.
${
  plan
    ? `- Crea entre ${plan.min} y ${plan.max} fondos nuevos en newBackgrounds con los lugares más propios de esta historia (id, descripción del lugar para el ilustrador, sin personas ni texto, y el fondo del catálogo más parecido por si falla el dibujo). Tienen que ser lugares distintos de todos los del catálogo, también de los que descansan, y cada uno tiene que salir en alguna escena.
- Fondos del catálogo disponibles:
${plan.disponibles.length ? plan.disponibles.map((f) => `  - ${f.id}: ${f.description}`).join("\n") : "  (ninguno: todos descansan, usa solo fondos nuevos)"}
- Fondos que descansan porque salieron en las últimas ${DESCANSO_HISTORIAS} historias (no los uses ni crees uno parecido): ${plan.descansando.map((f) => f.id).join(", ") || "ninguno"}.`
    : `- Fondos del catálogo:
${cat.fondos.map((f) => `  - ${f.id}: ${f.description}`).join("\n")}`
}
- characters de cada escena: de 1 a 3 personajes, cada uno en una posición distinta (left, center, right), con su profundidad, su expresión y una acción:${describirAcciones}
- Lo que hace cada personaje en cada línea (gestos, objetos que saca, reacciones, planos y transiciones) lo decide después la dirección de escena a partir de tu guion. Escribe la narración visual y concreta ("Mariana le arrancó la carta de las manos", "Esa noche…", "En la puerta apareció…") para que se pueda representar.
- expression: neutral, happy, sad, crying, angry, surprised, in-love o smug. En una línea, expression cambia la expresión de quien habla desde ese momento (null para no cambiarla; en las del narrador siempre null).
- camera: static, zoom-in, zoom-out, pan-left, pan-right o dramatic-zoom (zoom rápido a la cara de cameraTarget cuando empieza a hablar, el clásico momento de telenovela: para las revelaciones, 1 o 2 veces por parte). cameraTarget es null salvo en dramatic-zoom.${
  cat.musica?.length
    ? `

## Música
- music: cada parte lleva una pista de música de fondo que suena bajita durante todo el vídeo. Elige la que mejor encaje con el ambiente de esa parte, sobre todo con cómo termina. No repitas la misma pista en dos partes seguidas y varía a lo largo de la historia.
- Pistas disponibles (id · ambiente · descripción):
${cat.musica.map((m) => `  - ${m.id} · ${m.mood} · ${m.description}`).join("\n")}`
    : ""
}`;

const resumenRegistro = (registro) =>
  historiasVigentes(registro).map((s) => ({
    theme: idTema(s),
    title: s.title,
    synopsis: s.synopsis,
    tropes: s.tropes,
    setting: s.setting,
    characters: s.characters,
  }));

/**
 * Sortea las voces de una historia nueva (voces.json): el narrador, distinto del de la
 * historia anterior, y las voces candidatas que Claude reparte entre los personajes.
 * Lo que falte en el catálogo (nombre, perfil) se completa con lo que dice ElevenLabs.
 */
export const sortearVoces = async (registro) => {
  const catalogo = await cargarVoces();
  // Distinto del de la última historia y, si se puede, de los de las que siguen en curso:
  // los vídeos se intercalan y así cada historia suena distinta.
  const n = elegirNarrador(catalogo, [historiasVigentes(registro).at(-1)?.narrator, ...historiasEnCurso(registro).map((s) => s.narrator)]);
  const candidatas = elegirCandidatas(catalogo);
  const describir = async (id) => {
    try {
      return await describirVoz(configElevenLabs().apiKey, id);
    } catch (e) {
      console.warn(`  no se pudo describir la voz ${id}: ${e.message}`);
      return null;
    }
  };
  for (const v of candidatas) if (!v.genero || !v.nombre) v.perfil = (await describir(v.id)) ?? v.perfil;
  const nombre = n.name ?? (await describir(n.voice_id))?.split(" · ")[0] ?? null;
  const genero = n.gender === "F" ? "female" : n.gender === "M" ? "male" : null;
  return { narrador: { voiceId: n.voice_id, name: nombre, gender: genero }, candidatas };
};

/**
 * Prepara el encargo de una historia nueva: sortea el tema, las voces y los fondos, y escribe el
 * prompt. Devuelve el prompt (system, usuario, schema) y el encargo, el contexto con el que se
 * valida la respuesta (comprobarHistoria). Lo usan la API (inventarHistoria) y la cola en local
 * (scripts/cola.mjs), así las dos escriben con las mismas reglas.
 * `registro` tiene que llevar también la cola (conCola) para no repetir lo que ya espera turno.
 */
export const prepararEncargo = async ({ registro, ahora = new Date(), tema } = {}) => {
  const cat = await cargarCatalogos();
  const temas = await leerTemas();
  const vigentes = historiasVigentes(registro);
  const anterior = vigentes.length ? idTema(vigentes.at(-1)) : null;
  const enCurso = historiasEnCurso(registro).map(idTema);
  tema ??= elegirTema(temas, { anterior, enCurso });
  console.log(`  tema: ${tema.nombre}${anterior ? ` (la anterior fue ${anterior}; en curso: ${enCurso.join(", ") || "ninguna"})` : ""}`);
  const { narrador, candidatas: voces } = await sortearVoces(registro);
  const plan = planFondos(cat.fondos, await fondosRecientes(registro));
  console.log(`  fondos: ${plan.disponibles.length} disponibles, ${plan.descansando.length} descansando; crear entre ${plan.min} y ${plan.max} nuevos`);
  const ranuras = voces.map((v) => v.slot);
  console.log(`  narrador: ${narrador.name ?? narrador.voiceId}; voces candidatas: ${voces.map((v) => v.nombre ?? v.id).join(", ")}`);
  const partes = configPartes();
  const { zona } = configHorario();
  const fecha = fechaLocal(ahora, zona);

  const recientes = tema.opciones.nombresRepetibles
    ? []
    : [...new Set(vigentes.slice(-20).flatMap((s) => s.characters))];
  const mismoTema = vigentes.filter((s) => idTema(s) === tema.id).length;
  const usuario = `Fecha de hoy: ${fecha}.

Historias ya contadas (${vigentes.length}, ${mismoTema} de este tema), para no repetirte:
${vigentes.length ? JSON.stringify(resumenRegistro(registro), null, 1) : "(ninguna todavía)"}

${recientes.length ? `Nombres que no puedes usar porque salieron en las últimas historias: ${recientes.join(", ")}.\n\n` : ""}Inventa una historia nueva del tema «${tema.nombre}», distinta de todas las anteriores (sobre todo de las del mismo tema): otra premisa, otra combinación de recursos, otro lugar o ambiente${tema.opciones.nombresRepetibles ? "" : " y otros nombres"}. Escribe el guion completo de todas sus partes.`;

  return {
    system: promptSistema({ cat, voces, partes, narrador, plan, tema }),
    usuario,
    schema: esquemaHistoria(cat, ranuras),
    encargo: { fecha, tema: tema.id, narrador, voces, partes, plan },
  };
};

/**
 * Valida la respuesta a un encargo y comprueba que no repite. Devuelve { historia } (lista para
 * historia.json, sin guardar) o { errores }.
 */
export const comprobarHistoria = async (datos, encargo, registro) => {
  const cat = await cargarCatalogos();
  const tema = temaDe(await leerTemas(), encargo.tema);
  const { voces, partes, plan } = encargo;
  const errores = validarHistoria(datos, { cat, voces, partes, registro, plan, tema });
  if (errores.length) return { errores };
  return { historia: await completarHistoria(datos, { ...encargo, tema }) };
};

/**
 * Pide a Claude una historia nueva, la valida y comprueba que no repite.
 * No guarda nada: devuelve el objeto listo para historia.json.
 */
export const inventarHistoria = async ({ registro, ahora = new Date(), tema } = {}) => {
  registro ??= await leerRegistro();
  const { system, usuario, schema, encargo } = await prepararEncargo({ registro, ahora, tema });
  const messages = [{ role: "user", content: usuario }];
  for (let intento = 0; ; intento++) {
    const { mensaje, datos } = await pedir({ tarea: "historia", system, messages, schema, effort: "high", etiqueta: `historia ${intento + 1}` });
    const { historia, errores } = await comprobarHistoria(datos, encargo, registro);
    if (historia) return historia;
    console.warn(`  la historia no pasa la validación (${errores.length} problemas):\n    - ${errores.slice(0, 12).join("\n    - ")}`);
    if (intento >= REINTENTOS) throw new Error(`Claude no generó una historia válida tras ${REINTENTOS + 1} intentos`);
    messages.push(
      { role: "assistant", content: mensaje.content },
      {
        role: "user",
        content: `La historia tiene estos problemas:\n- ${errores.join("\n- ")}\n\nCorrígelos y devuelve la historia completa otra vez.`,
      },
    );
  }
};

const completarHistoria = async (datos, { fecha, voces, narrador, tema }) => {
  let id = `${fecha}-${slug(datos.title)}`;
  for (let n = 2; await existe(dirHistoria(id)); n++) id = `${fecha}-${slug(datos.title)}-${n}`;
  const fondosUsados = [...new Set(datos.parts.flatMap((p) => p.scenes.map((e) => e.background)))];
  return {
    id,
    theme: tema.id,
    title: datos.title,
    synopsis: datos.synopsis,
    tropes: datos.tropes,
    setting: datos.setting,
    created: fecha,
    // Las voces se copian ahora: el narrador y cada personaje suenan igual en todas las
    // partes aunque cambie voces.json.
    narrator: narrador,
    characters: datos.characters.map((c) => {
      const v = c.voiceSlot ? voces.find((x) => x.slot === c.voiceSlot) : null;
      // Las historias nuevas solo tienen personas (kind "animal" queda para las antiguas).
      return { ...c, kind: "human", shirtText: c.shirtText?.trim() || null, voiceId: v?.id ?? null, voiceName: v?.nombre ?? null };
    }),
    backgrounds: fondosUsados,
    newBackgrounds: datos.newBackgrounds,
    parts: datos.parts,
  };
};

/** Guarda historia.json y añade la historia al registro como "in-progress". */
export const guardarHistoria = async (historia, registro) => {
  registro ??= await leerRegistro();
  await escribirJSON(path.join(dirHistoria(historia.id), "historia.json"), historia);
  registro.stories.push(entradaRegistro(historia));
  await guardarRegistro(registro);
};

/**
 * El encargo de alargar una parte sin cambiar lo que pasa: el prompt, el schema y el contexto con
 * el que se valida la respuesta (comprobarAlargado). Lo usan la API (alargarParte) y la
 * preparación en local con Claude Code (scripts/preparar.mjs). `palabras` es el objetivo mínimo.
 */
export const prepararAlargado = async ({ historia, numeroParte, palabras = PALABRAS_MIN + 15, motivo }) => {
  const cat = await cargarCatalogos();
  const parte = historia.parts.find((p) => p.part === numeroParte);
  if (!parte) throw new Error(`La historia ${historia.id} no tiene parte ${numeroParte}`);
  const actuales = contarPalabras(parte);
  const objetivo = Math.max(palabras, PALABRAS_MIN + 15);
  const personajes = historia.characters.map((c) => c.id);
  const hablantes = ["narrator", ...historia.characters.filter((c) => c.voiceSlot && c.voiceId).map((c) => c.id)];
  const fondos = [...new Set([...historia.backgrounds, ...parte.scenes.map((e) => e.background)])];
  const schema = esquemaParte(cat, { fondos, personajes, hablantes });
  // Las voces ya están repartidas: se listan solo para que el prompt sea el mismo que al crear.
  const voces = historia.characters.filter((c) => c.voiceSlot).map((c) => ({ slot: c.voiceSlot, perfil: `asignada a ${c.name}` }));
  const total = historia.parts.length;
  const tema = temaDe(await leerTemas(), idTema(historia));
  const system = promptSistema({ cat, voces, partes: { min: total, max: total }, narrador: historia.narrator, tema });
  const usuario = `Esta es una historia ya escrita (no cambies nada que no sea la parte ${numeroParte}):
${JSON.stringify({ title: historia.title, synopsis: historia.synopsis, characters: historia.characters.map(({ id, name, description, voiceSlot }) => ({ id, name, description, voiceSlot })), parts: historia.parts }, null, 1)}

La parte ${numeroParte} tiene ${actuales} palabras${motivo ? ` (${motivo})` : ""} y necesita al menos ${objetivo} (como mucho ${PALABRAS_DURO_MAX}). Alárgala sin cambiar lo que pasa: mismo hook, mismos hechos en el mismo orden y el mismo final. Añade narración y diálogo (detalles, emociones, reacciones) o alguna escena intermedia si cabe (máximo 10 escenas). Usa solo los personajes y fondos que ya tiene la historia. Devuelve la parte ${numeroParte} completa.`;
  return { system, usuario, schema, contexto: { actuales, objetivo, fondos } };
};

/**
 * Valida la parte alargada (la respuesta al encargo). Devuelve { historia } con la parte
 * sustituida (sin guardar) o { errores }.
 */
export const comprobarAlargado = async (historia, numeroParte, datos, { objetivo, fondos }) => {
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) return { errores: ["La respuesta tiene que ser la parte completa (un objeto JSON)"] };
  const cat = await cargarCatalogos();
  const parte = historia.parts.find((p) => p.part === numeroParte);
  const alargada = { ...datos, part: numeroParte };
  // La parte alargada conserva su música (si es de antes de que hubiera música, vale la que elija Claude).
  if (parte.music) alargada.music = parte.music;
  const errores = validarParte(alargada, {
    cat,
    fondos: new Set(fondos),
    personajes: new Map(historia.characters.map((c) => [c.id, c])),
    numero: numeroParte,
    total: historia.parts.length,
    comprobarPalabras: [objetivo - 5, PALABRAS_DURO_MAX],
  });
  if (errores.length) return { errores };
  return { historia: { ...historia, parts: historia.parts.map((p) => (p.part === numeroParte ? alargada : p)) } };
};

/**
 * Pide a Claude que alargue una parte sin cambiar lo que pasa, y la sustituye en
 * historia.json. `palabras` es el objetivo mínimo.
 */
export const alargarParte = async ({ historia, numeroParte, palabras = PALABRAS_MIN + 15, motivo }) => {
  const { system, usuario, schema, contexto } = await prepararAlargado({ historia, numeroParte, palabras, motivo });
  const messages = [{ role: "user", content: usuario }];
  for (let intento = 0; ; intento++) {
    const { mensaje, datos } = await pedir({ tarea: "alargar", system, messages, schema, effort: "medium", maxTokens: 32000, etiqueta: `alargar parte ${numeroParte}` });
    const r = await comprobarAlargado(historia, numeroParte, datos, contexto);
    if (r.historia) {
      await escribirJSON(path.join(dirHistoria(historia.id), "historia.json"), r.historia);
      console.log(`  parte ${numeroParte} alargada: ${contexto.actuales} → ${contarPalabras(r.historia.parts.find((p) => p.part === numeroParte))} palabras`);
      return r.historia;
    }
    console.warn(`  la parte alargada no pasa la validación:\n    - ${r.errores.join("\n    - ")}`);
    if (intento >= 1) throw new Error(`No se pudo alargar la parte ${numeroParte}`);
    messages.push({ role: "assistant", content: mensaje.content }, { role: "user", content: `Problemas:\n- ${r.errores.join("\n- ")}\n\nCorrígelos y devuelve la parte completa.` });
  }
};


if (esPrincipal(import.meta)) {
  const historia = await inventarHistoria();
  console.log(JSON.stringify(historia, null, 2));
  for (const p of historia.parts) console.log(`Parte ${p.part}: ${p.scenes.length} escenas, ${contarPalabras(p)} palabras — ${p.hook}`);
}
