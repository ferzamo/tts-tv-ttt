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
import { guardarRegistro, historiasEnCurso, leerRegistro } from "./lib/registro.mjs";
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

/** Acciones y objetos por línea: también los usa la dirección que se añade a partes ya escritas. */
export const describirDireccion = `
- action de cada línea: lo que hace un personaje de la escena justo cuando empieza a sonar esa línea, para que el vídeo muestre lo que cuenta el guion. Es { character, action, target } o null. character es quien actúa (puede ser quien habla u otro de la escena, también en las líneas del narrador: "Mariana le dio la espalda" → character "mariana", action "turn-away"); target es a quién va dirigida (null para el más cercano). Acciones:
  - nod / shake-head: asiente / niega con la cabeza.
  - laugh: se ríe a carcajadas. sob: solloza con los hombros temblando.
  - tremble: tiembla de rabia, miedo o impacto.
  - lean-in: se inclina hacia target (confidencia, amenaza, seducción).
  - step-back: retrocede, se aparta de target (miedo, rechazo, sorpresa).
  - walk-to: camina hasta ponerse junto a target y se queda ahí.
  - leave: se va de la escena (si la línea es suya, al acabar de decirla) y ya no vuelve en esa escena.
  - turn-away: da la espalda (si la línea es suya, al acabar de decirla) hasta su siguiente línea.
  - kneel: cae de rodillas o se derrumba (súplica, dolor) y se queda abajo.
  - faint: se desmaya y cae; no vuelve a hablar en esa escena.
  - push: empuja a target. slap: le da una bofetada a target. hug: abraza a target. kiss: besa a target.
  - enter: entra caminando a mitad de escena por su lado. appear: aparición sorpresa: se abre una puerta de luz y aparece a contraluz, como una silueta, antes de verse (para el que llega en el peor momento, el muerto que vuelve, el invitado inesperado). Con enter o appear, el personaje está en characters de la escena (con acción de escena "idle") pero no se ve ni habla, actúa o reacciona antes de esa línea; entra una sola vez.
  Pon acción en la mayoría de las líneas en las que alguien hace algo o reacciona (el vídeo es más vivo cuanto más pasa), pero no en todas: muchas líneas tranquilas quedan mejor en null. Que encajen con el texto y con lo que pasa: no hagas actuar a un personaje que se fue o se desmayó. slap, push, faint y kneel solo en momentos fuertes, como mucho un par por parte.
- prop de cada línea: un objeto que un personaje de la escena saca o enseña cuando empieza esa línea y que sostiene hasta el final de la escena, o null (casi siempre). Es { character, item } con item: letter (carta), document (papel oficial: prueba de ADN, testamento, contrato), photo (foto), phone (móvil con mensajes), ring (anillo de compromiso en su cajita), wine-glass (copa de vino), bouquet (ramo de flores), baby (bebé en brazos). Úsalos cuando el objeto importa en la trama (la carta escondida, el resultado de la prueba, el anillo), no de adorno.
- reaction de cada línea: plano de reacción, el clásico de las telenovelas: al final de la línea la cámara corta a la cara de un personaje que escucha, que cambia a esa expresión (y la mantiene). Es { character, expression } o null. character no puede ser quien habla. Úsalo en las revelaciones, insultos, confesiones y golpes: cuando lo importante es cómo le cae a quien lo oye ("Él es tu padre" → reaction de la hija con surprised). Entre 2 y 4 por parte, no más: si se abusa pierde fuerza.`;

export const promptSistema = ({ cat, voces, partes, narrador, plan, tema }) => `Eres la guionista principal de una serie de historias animadas para TikTok. Cada historia se publica por capítulos, varios vídeos verticales al día, con un narrador y voces para algunos personajes. Inventas la historia completa, de principio a fin, y escribes el guion de todas sus partes. Nadie va a revisar ni elegir nada: lo que escribas se produce tal cual, así que tiene que estar listo para publicar.

## Tema de esta historia: ${tema.nombre}
${tema.texto}

## Público y lenguaje
- Público: chicas jóvenes que ven TikTok durante el día. Cada vídeo tiene que engancharlas en los 2 primeros segundos y dejarlas con ganas de ver la siguiente parte. Ritmo de storytime de TikTok.
- Español neutro con sabor latino, que se entienda en toda Latinoamérica y España.
- tropes: los recursos del tema que combina la historia.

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
- kind: "human" para las personas y "animal" para los animales antropomórficos (de pie, de cintura para arriba, con cara expresiva), si el tema los tiene.
- description: su papel y un retrato para el ilustrador, que los dibuja de cintura para arriba mirando a cámara: edad, complexión, tono de piel, peinado y color de pelo, ropa y un accesorio distintivo (en los animales: especie, pelaje, orejas y si llevan alguna prenda o accesorio). Que se distingan bien entre sí de un vistazo (pelo, colores de la ropa).
- colors: colores hex (#rrggbb) coherentes con la descripción (en los animales, skin es el pelaje de la cara y hair el de las orejas y la cabeza).
- shirtText: texto corto en mayúsculas (máximo 12 letras) que el programa escribe en el pecho de su camiseta, solo si el tema lo pide; si no, null.
- voiceSlot: ${
  voces.length
    ? `para esta historia hay estas voces de personaje:\n${voces.map((v) => `  - ${v.slot}: ${v.perfil}`).join("\n")}\n  Asigna cada voz a como mucho un personaje de su mismo género, al que mejor encaje por edad y carácter; los personajes con más diálogo deben tener voz. Que los acentos encajen con el país de la historia: como el lugar lo eliges tú, puedes ambientarla donde mejor suenen las voces disponibles.`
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
- depth: normal casi siempre. front: en primer plano, de espaldas a la cámara, muy cerca y medio cortado por un lado del encuadre y desenfocado (plano por encima del hombro: vemos la cara de con quien habla; solo left o right, con otro personaje que no esté en front, y sin reaction ni dramatic-zoom suyos porque no se le ve la cara). back: al fondo, más pequeño y un poco desenfocado (el que espía, la suegra que observa, el que escucha sin que lo vean). Úsalas para variar los planos, una o dos escenas por parte.
- La acción de escena es una sola por personaje; para lo que pasa durante la escena, usa la acción de cada línea:${describirDireccion}
- expression: neutral, happy, sad, crying, angry, surprised, in-love o smug. En una línea, expression cambia la expresión de quien habla desde ese momento (null para no cambiarla; en las del narrador siempre null).
- transition: cómo se entra en la escena desde la anterior (en la primera escena da igual). fade (fundido, lo normal), cut (corte seco: misma conversación que sigue, o golpe de efecto), black (fundido a negro: pasa el tiempo, "Esa noche…", "Años después…"), flash (destello blanco: revelación, recuerdo o golpe), swipe (barrido: cambio de lugar con ritmo). null para que se elija sola.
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
  registro.stories.map((s) => ({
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
  const n = elegirNarrador(catalogo, [registro.stories.at(-1)?.narrator, ...historiasEnCurso(registro).map((s) => s.narrator)]);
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
 * Pide a Claude una historia nueva, la valida y comprueba que no repite.
 * No guarda nada: devuelve el objeto listo para historia.json.
 */
export const inventarHistoria = async ({ registro, ahora = new Date(), tema } = {}) => {
  registro ??= await leerRegistro();
  const cat = await cargarCatalogos();
  const temas = await leerTemas();
  const anterior = registro.stories.length ? idTema(registro.stories.at(-1)) : null;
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
    : [...new Set(registro.stories.slice(-20).flatMap((s) => s.characters))];
  const mismoTema = registro.stories.filter((s) => idTema(s) === tema.id).length;
  const usuario = `Fecha de hoy: ${fecha}.

Historias ya contadas (${registro.stories.length}, ${mismoTema} de este tema), para no repetirte:
${registro.stories.length ? JSON.stringify(resumenRegistro(registro), null, 1) : "(ninguna todavía)"}

${recientes.length ? `Nombres que no puedes usar porque salieron en las últimas historias: ${recientes.join(", ")}.\n\n` : ""}Inventa una historia nueva del tema «${tema.nombre}», distinta de todas las anteriores (sobre todo de las del mismo tema): otra premisa, otra combinación de recursos, otro lugar o ambiente${tema.opciones.nombresRepetibles ? "" : " y otros nombres"}. Escribe el guion completo de todas sus partes.`;

  const system = promptSistema({ cat, voces, partes, narrador, plan, tema });
  const schema = esquemaHistoria(cat, ranuras);
  const messages = [{ role: "user", content: usuario }];
  for (let intento = 0; ; intento++) {
    const { mensaje, datos } = await pedir({ system, messages, schema, effort: "high", etiqueta: `historia ${intento + 1}` });
    const errores = validarHistoria(datos, { cat, voces, partes, registro, plan, tema });
    if (!errores.length) return completarHistoria(datos, { fecha, voces, narrador, tema });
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
      return { ...c, voiceId: v?.id ?? null, voiceName: v?.nombre ?? null };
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
  registro.stories.push({
    id: historia.id,
    theme: idTema(historia),
    title: historia.title,
    synopsis: historia.synopsis,
    tropes: historia.tropes,
    characters: historia.characters.map((c) => c.name),
    setting: historia.setting,
    narrator: historia.narrator?.voiceId ?? null,
    // Para la rotación: estos fondos descansan durante las próximas historias.
    backgrounds: historia.backgrounds,
    parts: historia.parts.length,
    created: historia.created,
    status: "in-progress",
    published: [],
  });
  await guardarRegistro(registro);
};

/**
 * Pide a Claude que alargue una parte sin cambiar lo que pasa, y la sustituye en
 * historia.json. `palabras` es el objetivo mínimo.
 */
export const alargarParte = async ({ historia, numeroParte, palabras = PALABRAS_MIN + 15, motivo }) => {
  const cat = await cargarCatalogos();
  const parte = historia.parts.find((p) => p.part === numeroParte);
  const actuales = contarPalabras(parte);
  const objetivo = Math.max(palabras, PALABRAS_MIN + 15);
  const personajes = new Map(historia.characters.map((c) => [c.id, c]));
  const hablantes = ["narrator", ...historia.characters.filter((c) => c.voiceSlot && c.voiceId).map((c) => c.id)];
  const fondos = [...new Set([...historia.backgrounds, ...parte.scenes.map((e) => e.background)])];
  const schema = esquemaParte(cat, { fondos, personajes: [...personajes.keys()], hablantes });
  // Las voces ya están repartidas: se listan solo para que el prompt sea el mismo que al crear.
  const voces = historia.characters.filter((c) => c.voiceSlot).map((c) => ({ slot: c.voiceSlot, perfil: `asignada a ${c.name}` }));
  const total = historia.parts.length;
  const tema = temaDe(await leerTemas(), idTema(historia));
  const system = promptSistema({ cat, voces, partes: { min: total, max: total }, narrador: historia.narrator, tema });
  const usuario = `Esta es una historia ya escrita (no cambies nada que no sea la parte ${numeroParte}):
${JSON.stringify({ title: historia.title, synopsis: historia.synopsis, characters: historia.characters.map(({ id, name, description, voiceSlot }) => ({ id, name, description, voiceSlot })), parts: historia.parts }, null, 1)}

La parte ${numeroParte} tiene ${actuales} palabras${motivo ? ` (${motivo})` : ""} y necesita al menos ${objetivo} (como mucho ${PALABRAS_DURO_MAX}). Alárgala sin cambiar lo que pasa: mismo hook, mismos hechos en el mismo orden y el mismo final. Añade narración y diálogo (detalles, emociones, reacciones) o alguna escena intermedia si cabe (máximo 10 escenas). Usa solo los personajes y fondos que ya tiene la historia. Devuelve la parte ${numeroParte} completa.`;

  const messages = [{ role: "user", content: usuario }];
  for (let intento = 0; ; intento++) {
    const { mensaje, datos } = await pedir({ system, messages, schema, effort: "medium", maxTokens: 32000, etiqueta: `alargar parte ${numeroParte}` });
    datos.part = numeroParte;
    // La parte alargada conserva su música (si es de antes de que hubiera música, vale la que elija Claude).
    if (parte.music) datos.music = parte.music;
    const errores = validarParte(datos, {
      cat,
      fondos: new Set(fondos),
      personajes,
      numero: numeroParte,
      total: historia.parts.length,
      comprobarPalabras: [objetivo - 5, PALABRAS_DURO_MAX],
    });
    if (!errores.length) {
      historia.parts = historia.parts.map((p) => (p.part === numeroParte ? datos : p));
      await escribirJSON(path.join(dirHistoria(historia.id), "historia.json"), historia);
      console.log(`  parte ${numeroParte} alargada: ${actuales} → ${contarPalabras(datos)} palabras`);
      return historia;
    }
    console.warn(`  la parte alargada no pasa la validación:\n    - ${errores.join("\n    - ")}`);
    if (intento >= 1) throw new Error(`No se pudo alargar la parte ${numeroParte}`);
    messages.push({ role: "assistant", content: mensaje.content }, { role: "user", content: `Problemas:\n- ${errores.join("\n- ")}\n\nCorrígelos y devuelve la parte completa.` });
  }
};


if (esPrincipal(import.meta)) {
  const historia = await inventarHistoria();
  console.log(JSON.stringify(historia, null, 2));
  for (const p of historia.parts) console.log(`Parte ${p.part}: ${p.scenes.length} escenas, ${contarPalabras(p)} palabras — ${p.hook}`);
}
