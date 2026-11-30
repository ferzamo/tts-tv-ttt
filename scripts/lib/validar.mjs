// Comprobaciones en código de lo que el JSON Schema no puede garantizar.
import { ETIQUETA_VALIDA, MAX_ETIQUETAS_POR_LINEA, etiquetasDe, quitarEtiquetas } from "./etiquetas.mjs";
import { contarPalabras, contarPalabrasTexto } from "./guion.mjs";

export const ESCENAS_MIN = 6;
export const ESCENAS_MAX = 10;
export const PERSONAJES_MAX = 6;
/** Fuera de esto se rehace la historia al crearla; entre 120 y 140 se alarga al generar la parte. */
export const PALABRAS_DURO_MIN = 120;
export const PALABRAS_DURO_MAX = 210;

const SLUG = /^[a-z][a-z0-9-]{0,40}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;
const TEXTO_CAMISETA = /^[A-ZÁÉÍÓÚÜÑ]{1,12}( [A-ZÁÉÍÓÚÜÑ]{1,12})?$/u;
/** Problemas con las etiquetas de interpretación de un texto que se va a leer. */
const revisarEtiquetas = (texto, donde) => {
  const err = [];
  const etiquetas = etiquetasDe(texto);
  const malas = etiquetas.filter((e) => !ETIQUETA_VALIDA.test(e));
  if (malas.length) err.push(`${donde}: etiqueta mal escrita ${malas.join(" ")} (en inglés y en minúsculas, p. ej. [crying])`);
  if (etiquetas.length > MAX_ETIQUETAS_POR_LINEA) err.push(`${donde}: como mucho ${MAX_ETIQUETAS_POR_LINEA} etiquetas por línea`);
  const sinEtiquetas = (texto ?? "").replace(/\[[^[\]]{1,40}\]/g, "");
  if (/[[\]]/.test(sinEtiquetas)) err.push(`${donde}: corchetes sueltos; solo se usan para etiquetas como [whispers]`);
  return err;
};

/** Acciones de línea que necesitan a otro personaje en la escena. */
export const ACCIONES_CON_OBJETIVO = new Set(["walk-to", "push", "slap", "hug", "kiss"]);

/** Acciones de línea con las que un personaje entra a mitad de escena. */
export const ACCIONES_ENTRADA = new Set(["enter", "appear"]);

/** Gestos con los brazos (src/brazos.ts): solo los hacen los personajes con brazos articulados. */
export const GESTOS = new Set(["point", "cover-face", "hand-on-heart", "hand-to-mouth", "hands-on-hips"]);

/**
 * Problemas con la acción, el objeto y la reacción de una línea (los tres son opcionales).
 * `conBrazos`: ids de los personajes que pueden hacer gestos (sin él, no se comprueba).
 */
export const validarDireccionLinea = (l, ids, donde, cat, conBrazos) => {
  const err = [];
  const a = l.action;
  if (a) {
    if (!ids.includes(a.character)) err.push(`${donde}: la acción es de "${a.character}", que no está en la escena`);
    if (cat?.lineActions && !cat.lineActions.includes(a.action)) err.push(`${donde}: la acción "${a.action}" no existe`);
    if (conBrazos && GESTOS.has(a.action) && !conBrazos.includes(a.character)) {
      err.push(`${donde}: ${a.character} no tiene brazos articulados: no puede hacer el gesto "${a.action}"`);
    }
    if (a.target != null) {
      if (a.target === a.character) err.push(`${donde}: "${a.action}" no puede ir dirigida a quien la hace`);
      else if (!ids.includes(a.target)) err.push(`${donde}: el objetivo "${a.target}" no está en la escena`);
    }
    if (ACCIONES_CON_OBJETIVO.has(a.action) && ids.length < 2) err.push(`${donde}: "${a.action}" necesita otro personaje en escena`);
  }
  const o = l.prop;
  if (o) {
    if (!ids.includes(o.character)) err.push(`${donde}: el objeto lo saca "${o.character}", que no está en la escena`);
    if (cat?.props && !cat.props.includes(o.item)) err.push(`${donde}: el objeto "${o.item}" no existe`);
  }
  const r = l.reaction;
  if (r) {
    if (!ids.includes(r.character)) err.push(`${donde}: reacciona "${r.character}", que no está en la escena`);
    else if (r.character === l.speaker) err.push(`${donde}: la reacción es de quien escucha, no de quien habla`);
    if (cat?.expressions && !cat.expressions.includes(r.expression)) err.push(`${donde}: la expresión "${r.expression}" no existe`);
  }
  return err;
};

/** Problemas con el plano de la línea `j` de la escena `e` (el montaje: master, close-up o detail). */
export const validarPlano = (e, j, donde, cat) => {
  const s = e.lines[j]?.shot;
  if (!s) return [];
  if (cat?.shots && !cat.shots.includes(s.type)) return [`${donde}: el plano "${s.type}" no existe`];
  const err = [];
  const c = s.character ? e.characters.find((x) => x.id === s.character) : null;
  if (s.character && !c) err.push(`${donde}: el plano es de "${s.character}", que no está en la escena`);
  if (s.type === "close-up") {
    if (!s.character) err.push(`${donde}: close-up necesita shotCharacter (de quién es el primer plano)`);
    else if (c && (c.depth ?? "normal") !== "normal") {
      err.push(`${donde}: close-up de ${s.character}, que está en ${c.depth} (de espaldas o al fondo): no se le vería la cara`);
    }
  }
  if (s.type === "detail" && !e.lines.slice(0, j + 1).some((l) => l.prop)) {
    err.push(`${donde}: detail necesita un objeto (prop) en esa línea o en una anterior de la escena`);
  }
  return err;
};

/** Profundidad, transición, entradas a mitad de escena, la dirección y el plano de cada línea. */
export const validarDireccionEscena = (e, donde, cat, conBrazos) => {
  const err = [];
  const ids = e.characters.map((c) => c.id);
  if (e.transition != null && cat?.transitions && !cat.transitions.includes(e.transition)) {
    err.push(`${donde}: la transición "${e.transition}" no existe`);
  }
  for (const c of e.characters) {
    const depth = c.depth ?? "normal";
    if (cat?.depths && !cat.depths.includes(depth)) err.push(`${donde}: la profundidad "${depth}" no existe`);
    if (depth === "front") {
      if (c.position === "center") err.push(`${donde}: "front" (primer plano) va a un lado, left o right, no en center`);
      if (!e.characters.some((o) => o.id !== c.id && (o.depth ?? "normal") !== "front")) {
        err.push(`${donde}: "front" necesita a otro personaje en escena que no esté en primer plano`);
      }
    }
  }
  if (e.characters.length && e.characters.every((c) => c.depth === "back")) err.push(`${donde}: no pueden estar todos al fondo (back)`);
  // En primer plano se le ve de espaldas: no se le puede ver la cara.
  const deEspaldas = new Set(e.characters.filter((c) => c.depth === "front" && c.position !== "center").map((c) => c.id));
  if (deEspaldas.has(e.cameraTarget)) err.push(`${donde}: dramatic-zoom no puede ir a ${e.cameraTarget}, que está en primer plano y de espaldas`);
  (e.lines ?? []).forEach((l, j) => {
    if (l.reaction && deEspaldas.has(l.reaction.character)) {
      err.push(`${donde}, línea ${j + 1}: ${l.reaction.character} está en primer plano y de espaldas; su reacción no se vería`);
    }
  });

  // Quien entra a mitad de escena (enter/appear) no hace nada antes de entrar, y entra una sola vez.
  const entra = new Map();
  (e.lines ?? []).forEach((l, j) => {
    const a = l.action;
    if (a && ACCIONES_ENTRADA.has(a.action)) {
      if (entra.has(a.character)) err.push(`${donde}, línea ${j + 1}: ${a.character} ya había entrado en la escena`);
      else entra.set(a.character, j);
      const c = e.characters.find((x) => x.id === a.character);
      if (c && c.action !== "idle") err.push(`${donde}: ${a.character} entra con "${a.action}" en una línea; su acción de escena tiene que ser "idle"`);
    }
  });
  /** Quién tiene ya un objeto en la mano (lo sostiene hasta el final de la escena). */
  const conObjeto = new Set();
  (e.lines ?? []).forEach((l, j) => {
    const t = `${donde}, línea ${j + 1}`;
    if (l.prop) conObjeto.add(l.prop.character);
    if (l.action && GESTOS.has(l.action.action) && conObjeto.has(l.action.character)) {
      err.push(`${t}: ${l.action.character} tiene un objeto en la mano: no puede hacer el gesto "${l.action.action}"`);
    }
    err.push(...validarDireccionLinea(l, ids, t, cat, conBrazos));
    err.push(...validarPlano(e, j, t, cat));
    const antes = (id) => entra.has(id) && j < entra.get(id);
    if (antes(l.speaker)) err.push(`${t}: ${l.speaker} habla antes de entrar en la escena`);
    if (l.action && antes(l.action.character)) err.push(`${t}: ${l.action.character} actúa antes de entrar en la escena`);
    if (l.action?.target && entra.has(l.action.target) && j < entra.get(l.action.target)) {
      err.push(`${t}: ${l.action.target} todavía no ha entrado en la escena`);
    }
    if (l.prop && antes(l.prop.character)) err.push(`${t}: ${l.prop.character} saca un objeto antes de entrar en la escena`);
    if (l.reaction && antes(l.reaction.character)) err.push(`${t}: ${l.reaction.character} reacciona antes de entrar en la escena`);
    if (l.shot?.character && antes(l.shot.character)) err.push(`${t}: el plano es de ${l.shot.character}, que todavía no ha entrado en la escena`);
  });
  return err;
};

/** Solo la dirección de una parte, para la que se añade a partes ya escritas. */
export const validarDireccion = (parte, cat, { conBrazos } = {}) =>
  (parte.scenes ?? []).flatMap((e, i) => validarDireccionEscena(e, `Escena ${i + 1}`, cat, conBrazos));

const LLAMADAS_A_INTERACTUAR = /\b(coment[ae]n?|comentarios?|s[ií]gueme|s[ií]ganme|dale like|suscr[ií]bete|link en)\b/i;

export const normalizar = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const slug = (s) => normalizar(s).replace(/ /g, "-").slice(0, 60);

const TRATAMIENTOS = new Set(["don", "dona", "senor", "senora", "senorita", "tia", "tio", "abuela", "abuelo", "padre", "madre", "doctor", "doctora", "dr", "dra"]);
/** Nombre de pila para comparar repeticiones: "Doña Victoria Arango" → "victoria". */
export const nombreDePila = (nombre) => normalizar(nombre).split(" ").find((p) => !TRATAMIENTOS.has(p)) ?? normalizar(nombre);

/**
 * Valida una parte. `ctx`: { cat, fondos: Set, descansando?: Set, personajes: Map(id → personaje), numero, total, comprobarPalabras }
 */
export const validarParte = (parte, ctx) => {
  const err = [];
  const p = `Parte ${ctx.numero}`;
  if (parte.part !== ctx.numero) err.push(`${p}: "part" debe valer ${ctx.numero}`);
  if (!quitarEtiquetas(parte.hook)) err.push(`${p}: falta el hook`);
  else if (contarPalabrasTexto(parte.hook) > 18) err.push(`${p}: el hook tiene que ser una frase corta (máximo 18 palabras)`);
  if (ctx.numero === 1 && parte.recap?.trim()) err.push(`${p}: la parte 1 no lleva resumen (recap debe ser "")`);
  if (ctx.numero > 1 && !parte.recap?.trim()) err.push(`${p}: desde la parte 2 hace falta una frase de resumen en recap`);
  if (!parte.caption?.trim()) err.push(`${p}: falta caption`);
  if (etiquetasDe(parte.caption).length) err.push(`${p}: el caption no puede llevar etiquetas entre corchetes`);
  // Sin "music" (historias de antes de la música) la elige props.mjs; el schema la exige en las nuevas.
  if (parte.music != null && ctx.cat?.musica?.length && !ctx.cat.musica.some((m) => m.id === parte.music)) {
    err.push(`${p}: la música "${parte.music}" no está en el catálogo`);
  }
  err.push(...revisarEtiquetas(parte.hook, `${p}, hook`), ...revisarEtiquetas(parte.recap, `${p}, recap`));
  for (const campo of ["hook", "recap", "caption"]) {
    if (LLAMADAS_A_INTERACTUAR.test(parte[campo] ?? "")) err.push(`${p}: ${campo} pide interactuar al espectador; está prohibido`);
  }
  const n = parte.scenes?.length ?? 0;
  if (n < ESCENAS_MIN || n > ESCENAS_MAX) err.push(`${p}: tiene ${n} escenas y deben ser entre ${ESCENAS_MIN} y ${ESCENAS_MAX}`);

  (parte.scenes ?? []).forEach((e, i) => {
    const s = `${p}, escena ${i + 1}`;
    if (ctx.descansando?.has(e.background)) {
      err.push(`${s}: el fondo "${e.background}" está descansando (salió en una de las últimas historias); usa uno disponible o uno nuevo`);
    } else if (!ctx.fondos.has(e.background)) err.push(`${s}: el fondo "${e.background}" no existe`);
    const ids = e.characters.map((c) => c.id);
    if (e.characters.length < 1 || e.characters.length > 3) err.push(`${s}: tiene que haber entre 1 y 3 personajes en escena`);
    if (new Set(ids).size !== ids.length) err.push(`${s}: un personaje aparece dos veces`);
    const posiciones = e.characters.map((c) => c.position);
    if (new Set(posiciones).size !== posiciones.length) err.push(`${s}: dos personajes en la misma posición`);
    for (const c of e.characters) {
      if (!ctx.personajes.has(c.id)) err.push(`${s}: el personaje "${c.id}" no existe`);
      if ((c.action === "slap" || c.action === "hug") && e.characters.length < 2) {
        err.push(`${s}: "${c.action}" necesita otro personaje en escena`);
      }
    }
    if (e.camera === "dramatic-zoom" && !ids.includes(e.cameraTarget)) {
      err.push(`${s}: dramatic-zoom necesita cameraTarget con un personaje que esté en la escena`);
    }
    if (!e.lines?.length) err.push(`${s}: no tiene líneas`);
    err.push(...validarDireccionEscena(e, s, ctx.cat));
    (e.lines ?? []).forEach((l, j) => {
      const t = `${s}, línea ${j + 1}`;
      if (!quitarEtiquetas(l.text)) err.push(`${t}: texto vacío`);
      err.push(...revisarEtiquetas(l.text, t));
      if (LLAMADAS_A_INTERACTUAR.test(l.text ?? "")) err.push(`${t}: pide interactuar al espectador; está prohibido`);
      if (l.speaker === "narrator") return;
      const pj = ctx.personajes.get(l.speaker);
      if (!pj) err.push(`${t}: el hablante "${l.speaker}" no existe`);
      else if (!pj.voiceSlot) err.push(`${t}: ${pj.name} no tiene voz; sus frases las cuenta el narrador en estilo indirecto`);
      else if (!ids.includes(l.speaker)) err.push(`${t}: ${pj.name} habla pero no está en la escena`);
    });
  });

  if (ctx.comprobarPalabras) {
    const palabras = contarPalabras(parte);
    const [min, max] = ctx.comprobarPalabras;
    if (palabras < min || palabras > max) err.push(`${p}: tiene ${palabras} palabras y deben ser entre ${min} y ${max}`);
  }
  return err;
};

/**
 * Valida una historia recién inventada.
 * ctx: { cat, voces: [{ slot, genero }], partes: {min,max}, registro, plan: planFondos(), tema }
 */
export const validarHistoria = (h, ctx) => {
  const err = [];
  if (!h.title?.trim()) err.push("Falta el título");

  const personajes = new Map();
  if (h.characters.length < 2 || h.characters.length > PERSONAJES_MAX) {
    err.push(`Tiene que haber entre 2 y ${PERSONAJES_MAX} personajes`);
  }
  const ranurasUsadas = new Set();
  for (const c of h.characters) {
    if (!SLUG.test(c.id) || c.id === "narrator") err.push(`Id de personaje no válido: "${c.id}" (minúsculas sin acentos)`);
    if (personajes.has(c.id)) err.push(`Id de personaje repetido: ${c.id}`);
    personajes.set(c.id, c);
    if (c.kind && c.kind !== "human") err.push(`${c.name}: todos los personajes tienen que ser personas (nada de animales)`);
    if (c.shirtText && !TEXTO_CAMISETA.test(c.shirtText)) {
      err.push(`${c.name}: shirtText "${c.shirtText}" tiene que ser una palabra corta en mayúsculas (máximo 12 letras)`);
    }
    for (const [k, v] of Object.entries(c.colors ?? {})) {
      if (!HEX.test(v)) err.push(`${c.name}: el color ${k} "${v}" no es un hex #rrggbb`);
    }
    if (c.voiceSlot) {
      const voz = ctx.voces.find((v) => v.slot === c.voiceSlot);
      if (!voz) err.push(`${c.name}: la voz ${c.voiceSlot} no está entre las disponibles`);
      else if (voz.genero && voz.genero !== c.gender) {
        err.push(`${c.name} es ${c.gender === "male" ? "hombre" : "mujer"} y la voz ${c.voiceSlot} es de ${voz.genero === "male" ? "hombre" : "mujer"}`);
      }
      if (ranurasUsadas.has(c.voiceSlot)) err.push(`La voz ${c.voiceSlot} está asignada a más de un personaje`);
      ranurasUsadas.add(c.voiceSlot);
    }
  }
  const nombres = h.characters.map((c) => normalizar(c.name));
  if (new Set(nombres).size !== nombres.length) err.push("Dos personajes se llaman igual");

  // Rotación: solo valen los fondos que no descansan y los nuevos de esta historia.
  const idsCatalogo = new Set(ctx.cat.fondos.map((f) => f.id));
  const plan = ctx.plan;
  const fondos = new Set(plan.disponibles.map((f) => f.id));
  const descansando = new Set(plan.descansando.map((f) => f.id));
  const n = h.newBackgrounds.length;
  if (n < plan.min || n > plan.max) err.push(`Tiene ${n} fondos nuevos y deben ser entre ${plan.min} y ${plan.max}`);
  for (const f of h.newBackgrounds) {
    if (!SLUG.test(f.id)) err.push(`Id de fondo no válido: "${f.id}"`);
    if (idsCatalogo.has(f.id) || fondos.has(f.id)) err.push(`El fondo nuevo "${f.id}" ya existe; elige otro id`);
    fondos.add(f.id);
  }
  const usados = new Set(h.parts.flatMap((p) => p.scenes.map((e) => e.background)));
  for (const f of h.newBackgrounds) if (!usados.has(f.id)) err.push(`El fondo nuevo "${f.id}" no se usa en ninguna escena`);

  const { min, max } = ctx.partes;
  if (h.parts.length < min || h.parts.length > max) err.push(`Tiene ${h.parts.length} partes y deben ser entre ${min} y ${max}`);
  h.parts.forEach((parte, i) => {
    err.push(
      ...validarParte(parte, {
        cat: ctx.cat,
        fondos,
        descansando,
        personajes,
        numero: i + 1,
        total: h.parts.length,
        comprobarPalabras: [PALABRAS_DURO_MIN, PALABRAS_DURO_MAX],
      }),
    );
  });

  // No repetir: título ya usado o nombres de personajes de las últimas 20 historias.
  const anteriores = ctx.registro.stories.filter((s) => s.status !== "cancelled");
  if (anteriores.some((s) => normalizar(s.title) === normalizar(h.title ?? ""))) {
    err.push(`El título "${h.title}" ya se usó; inventa otro`);
  }
  if (!ctx.tema?.opciones?.nombresRepetibles) {
    const recientes = new Set(anteriores.slice(-20).flatMap((s) => s.characters.map(nombreDePila)));
    const repetidos = h.characters.filter((c) => recientes.has(nombreDePila(c.name))).map((c) => c.name);
    if (repetidos.length) err.push(`Estos nombres ya salieron en historias recientes: ${repetidos.join(", ")}. Usa otros`);
  }
  return err;
};
