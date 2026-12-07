// Dirección de escena de una parte: Claude lee el guion ya escrito y decide, línea a línea, qué
// hace cada personaje, qué objeto saca, a quién se ve reaccionar y en qué plano se ve (montaje),
// y en cada escena la transición y quién va en primer plano o al fondo. No cambia nada del texto (el audio no cambia) y respeta
// lo que ya estuviera decidido.
//
// Va en una llamada aparte de la historia porque la API compila el schema en una gramática con
// un tamaño máximo, y el de la historia entera con todo esto dentro lo pasaba. Por lo mismo, este
// schema es plano: sin objetos anidados ni anyOf, con "" o "none" para "nada".
import path from "node:path";
import { escribirJSON } from "./lib/archivos.mjs";
import { cargarCatalogos } from "./lib/catalogos.mjs";
import { pedir } from "./lib/claude.mjs";
import { dirHistoria } from "./lib/rutas.mjs";
import { GESTOS, validarDireccion } from "./lib/validar.mjs";

const CAMPOS_LINEA = ["action", "prop", "reaction", "shot"];
const NADA = "none";
const AUTO = "auto";

/** Qué puede hacer cada personaje en una línea (para el prompt). */
export const describirDireccion = `
## Cada línea
Lo que pasa justo cuando empieza a sonar esa línea, para que el vídeo muestre lo que cuenta el guion. Lo hace un personaje de la escena (puede ser quien habla u otro, también en las líneas del narrador: "Mariana le dio la espalda" → actor "mariana", action "turn-away").
- action / actor / target: la acción, quién la hace y a quién va dirigida ("" para el más cercano). action "none" y actor "" si no pasa nada. Acciones:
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
  - point / cover-face / hand-on-heart / hand-to-mouth / hands-on-hips: gestos con los brazos, SOLO para los personajes con brazos articulados (lo dice la lista de personajes): señalar a target (acusar, «¡tú!»), taparse la cara con las manos (vergüenza, llanto, horror), la mano al corazón (amor, dolor, juramento), la mano a la boca (sorpresa, «no puede ser»), las manos en la cintura (desafío, chulería). Se mantienen mientras dura la línea. Dan mucha vida: úsalos en varias líneas de cada parte. Quien ya tiene un objeto en la mano no gesticula. Taparse la cara y la mano a la boca se ven bien en close-up; los demás, mejor en master.
  - enter: entra caminando a mitad de escena. appear: aparición sorpresa: se abre una puerta de luz y aparece a contraluz (el que llega en el peor momento, el que todos daban por muerto). Con enter o appear el personaje no se ve, ni habla, ni actúa, ni reacciona antes de esa línea, y su acción de escena tiene que ser "idle".
  Pon acción en la mayoría de las líneas en las que alguien hace algo o reacciona (el vídeo es más vivo cuanto más pasa), pero no en todas: muchas líneas tranquilas quedan mejor sin nada. Que encajen con el texto y con lo que pasa: nadie actúa después de irse o desmayarse. slap, push, faint y kneel solo en momentos fuertes, como mucho un par por parte.
- prop / propCharacter: un objeto que ese personaje saca o enseña cuando empieza la línea y sostiene hasta el final de la escena ("none" y "" casi siempre): letter (carta), document (papel oficial: prueba de ADN, testamento, contrato), photo (foto), phone (móvil con mensajes), ring (anillo de compromiso en su cajita), wine-glass (copa de vino), bouquet (ramo de flores), baby (bebé en brazos). Solo cuando el objeto importa en la trama.
- reaction / reactor: plano de reacción, el clásico de las telenovelas: al final de la línea la cámara corta a la cara de reactor, que cambia a esa expresión (neutral, happy, sad, crying, angry, surprised, in-love, smug) y la mantiene. reactor nunca es quien habla. En las revelaciones, insultos, confesiones y golpes; entre 2 y 4 por parte. "none" y "" si no hay.
- shot / shotCharacter: el plano en el que se ve la línea, como en el montaje de una serie (cortes secos al empezar la línea):
  - master: plano de conjunto, el de la cámara de la escena. Para situar (la primera línea de cada escena casi siempre), para la mayoría de las líneas del narrador y para todo lo que hacen dos personajes a la vez o alguien que se mueve: las líneas con walk-to, leave, enter, appear, faint, kneel, push, slap, hug, kiss o step-back van siempre en master. shotCharacter "".
  - close-up: primer plano de shotCharacter, con el fondo y los demás desenfocados. En los diálogos, plano y contraplano: primer plano de quien habla en cada réplica. También el primer plano de alguien que escucha en silencio algo que le cambia la vida. Nunca de quien está en front (de espaldas) o en back (al fondo).
  - detail: plano detalle del objeto que se saca en esa línea o que alguien ya tiene en la mano (la carta, la prueba de ADN, el anillo, el móvil con los mensajes): se ve grande en sus manos un par de segundos. shotCharacter: quien lo tiene. Casi siempre en la línea en la que se saca el objeto.
  Varía el ritmo: en una escena con diálogo, alterna master y primeros planos; que no haya más de 3 líneas seguidas en el mismo plano.

## Cada escena
- transition: cómo se entra desde la escena anterior: fade (fundido, lo normal), cut (corte seco: la misma conversación sigue, o golpe de efecto), black (fundido a negro: pasa el tiempo, "Esa noche…", "Años después…"), flash (destello: revelación, recuerdo o golpe), swipe (barrido: cambio de lugar con ritmo), o auto para que se elija sola.
- front: id del personaje en primer plano, de espaldas a la cámara y desenfocado a un lado (plano por encima del hombro: se ve la cara de con quien habla). Solo uno en posición left o right, con otro personaje en escena, y sin reacciones suyas. "" casi siempre.
- back: id del personaje al fondo, más pequeño y desenfocado (el que espía, la suegra que observa). "" casi siempre.
Usa front y back en una o dos escenas por parte, para variar los planos.`;

const enumero = (valores, description) => ({ type: "string", enum: valores, ...(description ? { description } : {}) });
const objeto = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

/**
 * Schema plano de la dirección de una parte: ids y valores como enum, "" o "none" para nada.
 * Sin `gestos` (ningún personaje con brazos articulados) no se ofrecen los gestos con los brazos.
 */
export const esquemaDireccion = (cat, personajes, { gestos = true } = {}) => {
  const id = enumero(["", ...personajes]);
  const acciones = gestos ? cat.lineActions : cat.lineActions.filter((a) => !GESTOS.has(a));
  return objeto({
    scenes: {
      type: "array",
      items: objeto({
        transition: enumero([AUTO, ...cat.transitions]),
        front: id,
        back: id,
        lines: {
          type: "array",
          items: objeto({
            action: enumero([NADA, ...acciones]),
            actor: id,
            target: id,
            prop: enumero([NADA, ...cat.props]),
            propCharacter: id,
            reaction: enumero([NADA, ...cat.expressions]),
            reactor: id,
            shot: enumero(cat.shots),
            shotCharacter: id,
          }),
        },
      }),
    },
  });
};

/** La dirección plana de una línea en el formato de historia.json (objetos o null). */
export const lineaDesdePlano = (d) => ({
  action: d.action && d.action !== NADA ? { character: d.actor ?? "", action: d.action, target: d.target || null } : null,
  prop: d.prop && d.prop !== NADA ? { character: d.propCharacter ?? "", item: d.prop } : null,
  reaction: d.reaction && d.reaction !== NADA ? { character: d.reactor ?? "", expression: d.reaction } : null,
  shot: d.shot ? { type: d.shot, character: d.shot === "master" ? null : d.shotCharacter || null } : null,
});

/** La parte sin nada de dirección, como la deja el guion (para volver a dirigirla desde cero). */
export const quitarDireccion = (parte) => ({
  ...parte,
  scenes: parte.scenes.map(({ transition, ...e }) => ({
    ...e,
    characters: e.characters.map(({ depth, ...c }) => c),
    lines: e.lines.map((l) => Object.fromEntries(Object.entries(l).filter(([k]) => !CAMPOS_LINEA.includes(k)))),
  })),
});

/** ¿Le falta a la parte algún campo de dirección? (partes nuevas o de antes de que existiera). */
export const faltaDireccion = (parte) =>
  parte.scenes.some((e) => !("transition" in e) || e.lines.some((l) => CAMPOS_LINEA.some((k) => !(k in l))));

/**
 * Junta la dirección (en formato plano) con la parte, sin tocar los campos que ya tenía.
 * null si Claude no devolvió las mismas escenas y líneas.
 */
export const aplicarDireccion = (parte, direccion) => {
  if (direccion.scenes?.length !== parte.scenes.length) return null;
  if (parte.scenes.some((e, i) => direccion.scenes[i].lines?.length !== e.lines.length)) return null;
  return {
    ...parte,
    scenes: parte.scenes.map((e, i) => {
      const d = direccion.scenes[i];
      const res = { ...e };
      if (!("transition" in e)) res.transition = d.transition && d.transition !== AUTO ? d.transition : null;
      // La profundidad solo se decide aquí si la escena no la tenía.
      if (e.characters.every((c) => !("depth" in c))) {
        res.characters = e.characters.map((c) => ({
          ...c,
          depth: c.id === d.front ? "front" : c.id === d.back ? "back" : "normal",
        }));
      }
      res.lines = e.lines.map((l, j) => {
        const nuevo = lineaDesdePlano(d.lines[j]);
        // Un primer plano sin personaje es de quien dice la línea.
        if (nuevo.shot?.type === "close-up" && !nuevo.shot.character && l.speaker !== "narrator") nuevo.shot.character = l.speaker;
        const linea = { ...l };
        for (const k of CAMPOS_LINEA) if (!(k in l)) linea[k] = nuevo[k];
        return linea;
      });
      return res;
    }),
  };
};

/**
 * El encargo de la dirección de una parte: el prompt y el schema que se le pasan a Claude, por la
 * API (dirigirParte) o en local con Claude Code (scripts/preparar.mjs), así los dos dirigen igual.
 */
export const prepararDireccion = async ({ historia, numeroParte }) => {
  const parte = historia.parts.find((p) => p.part === numeroParte);
  if (!parte) throw new Error(`La historia ${historia.id} no tiene parte ${numeroParte}`);
  const cat = await cargarCatalogos();
  const personajes = historia.characters.map((c) => c.id);
  // Solo los personajes con brazos articulados (dibujados con el contrato de brazos) hacen gestos.
  const conBrazos = historia.characters.filter((c) => c.arms === true).map((c) => c.id);
  const system = `Eres la directora de escena de una serie de historias animadas para TikTok. El guion ya está escrito y grabado: no cambias ni una palabra. Tu trabajo es decidir qué hacen los personajes en cada línea, qué objetos sacan, a quién se ve reaccionar, en qué plano se ve cada línea y cómo se pasa de una escena a otra, para que el vídeo muestre lo que cuenta el guion.
${describirDireccion}`;
  const escenas = parte.scenes.map((e, i) => ({
    escena: i + 1,
    fondo: e.background,
    camara: e.camera,
    personajesEnEscena: e.characters.map((c) => ({ id: c.id, posicion: c.position, accionDeEscena: c.action })),
    lineas: e.lines.map((l, j) => {
      const yaDecidido = Object.fromEntries(CAMPOS_LINEA.filter((k) => l[k]).map((k) => [k, l[k]]));
      return { linea: j + 1, speaker: l.speaker, text: l.text, ...(Object.keys(yaDecidido).length ? { yaDecidido } : {}) };
    }),
  }));
  const usuario = `Personajes de la historia «${historia.title}»:
${historia.characters.map((c) => `- ${c.id}: ${c.name}. ${c.description}${c.arms === true ? " (brazos articulados: puede hacer gestos)" : ""}`).join("\n")}
${conBrazos.length ? "" : "\nNingún personaje de esta historia tiene brazos articulados: no hay gestos con los brazos.\n"}
Parte ${numeroParte}, escena a escena:
${JSON.stringify(escenas, null, 1)}

Devuelve, para cada una de las ${parte.scenes.length} escenas en el mismo orden, su transition, front y back, y una entrada por cada una de sus líneas en el mismo orden. Si una línea trae algo en yaDecidido, repítelo igual. Todos los personajes que nombres tienen que estar en personajesEnEscena de esa escena.`;
  return { system, usuario, schema: esquemaDireccion(cat, personajes, { gestos: conBrazos.length > 0 }) };
};

/**
 * Valida una dirección en formato plano (la respuesta al encargo) y la junta con la parte.
 * Devuelve { historia } con la parte dirigida (sin guardar) o { errores }.
 */
export const comprobarDireccion = async (historia, numeroParte, datos) => {
  const parte = historia.parts.find((p) => p.part === numeroParte);
  const cat = await cargarCatalogos();
  const conBrazos = historia.characters.filter((c) => c.arms === true).map((c) => c.id);
  const dirigida = parte && datos && typeof datos === "object" ? aplicarDireccion(parte, datos) : null;
  const errores = dirigida ? validarDireccion(dirigida, cat, { conBrazos }) : ["No tiene las mismas escenas y líneas que la parte"];
  if (errores.length) return { errores };
  return { historia: { ...historia, parts: historia.parts.map((p) => (p.part === numeroParte ? dirigida : p)) } };
};

/** Resumen de la dirección de una parte, para los logs. */
export const resumirDireccion = (parte) => {
  const lineas = parte.scenes.flatMap((e) => e.lines);
  const n = (k) => lineas.filter((l) => l[k]).length;
  const planos = (tipo) => lineas.filter((l) => l.shot?.type === tipo).length;
  const gestos = lineas.filter((l) => GESTOS.has(l.action?.action)).length;
  return (
    `${n("action")} acciones, ${n("prop")} objetos, ${n("reaction")} reacciones, ` +
    `${planos("close-up")} primeros planos, ${planos("detail")} planos detalle, ${gestos} gestos`
  );
};

/**
 * Completa con la API la dirección de una parte a la que le falta y guarda historia.json.
 * Devuelve la historia (igual que estaba si no faltaba nada).
 */
export const dirigirParte = async ({ historia, numeroParte }) => {
  const parte = historia.parts.find((p) => p.part === numeroParte);
  if (!parte || !faltaDireccion(parte)) return historia;
  const { system, usuario, schema } = await prepararDireccion({ historia, numeroParte });
  const messages = [{ role: "user", content: usuario }];
  for (let intento = 0; ; intento++) {
    const { mensaje, datos } = await pedir({
      tarea: "direccion",
      system,
      messages,
      schema,
      effort: "medium",
      maxTokens: 16000,
      etiqueta: `dirección parte ${numeroParte}`,
    });
    const r = await comprobarDireccion(historia, numeroParte, datos);
    if (r.historia) {
      await escribirJSON(path.join(dirHistoria(historia.id), "historia.json"), r.historia);
      console.log(`  parte ${numeroParte} dirigida: ${resumirDireccion(r.historia.parts.find((p) => p.part === numeroParte))}`);
      return r.historia;
    }
    console.warn(`  la dirección no pasa la validación:\n    - ${r.errores.join("\n    - ")}`);
    if (intento >= 1) throw new Error(`No se pudo dirigir la parte ${numeroParte}`);
    messages.push(
      { role: "assistant", content: mensaje.content },
      { role: "user", content: `Problemas:\n- ${r.errores.join("\n- ")}\n\nCorrígelos y devuelve la dirección completa.` },
    );
  }
};
