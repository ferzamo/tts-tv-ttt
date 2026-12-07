// Claude → SVG de personajes y fondos nuevos, con validación y respaldo.
//
// Solo se ejecuta al crear una historia. Cada SVG se valida así:
//   1. contrato (parseo, viewBox, grupos, elementos prohibidos, tamaño),
//   2. fotograma de prueba con renderStill,
//   3. revisión con visión: Claude mira el fotograma y confirma que se ve bien.
// Tras 2 intentos fallidos: un fondo usa el más parecido del catálogo; un personaje,
// una silueta genérica dibujada por código con sus colores.
//
// Los personajes llevan los brazos aparte, articulados (src/brazos.ts), y la revisión mira
// también una imagen con varias poses. Si el personaje está bien pero los brazos no se mueven
// bien (o no los dibujó aparte), vale igual con los brazos quietos: mejor que la silueta.
import fs from "node:fs/promises";
import path from "node:path";
import { enParalelo, escribirJSON, leerJSON } from "./lib/archivos.mjs";
import { pedir } from "./lib/claude.mjs";
import { COLORES_NOMBRE } from "./lib/props.mjs";
import { CATALOGO_FONDOS, DIR_FONDOS, DIR_REFERENCIA, DIR_REVISION, dirHistoria, esPrincipal } from "./lib/rutas.mjs";
import { siluetaGenerica, tieneBrazos, validarSvgFondo, validarSvgPersonaje } from "./lib/svg.mjs";
import { empaquetar, renderizarFotograma } from "./render.mjs";

const INTENTOS = 2;

const ejemplos = async () => ({
  personajes: await Promise.all(
    ["valeria", "sebastian"].map((id) => fs.readFile(path.join(DIR_REFERENCIA, `${id}.svg`), "utf8")),
  ),
  fondo: await fs.readFile(path.join(DIR_FONDOS, "salon-mansion.svg"), "utf8"),
});

const ESTILO = `Estilo de la serie: ilustración plana tipo cartoon para TikTok, colores cálidos y dramáticos, formas limpias con trazos curvos, sombras con uno o dos tonos más oscuros del mismo color y algún brillo suave. Sin degradados complicados (como mucho alguno lineal o radial sencillo). Todos los dibujos tienen que parecer de la misma serie que los ejemplos.`;

const PROHIBIDO = `Prohibido: <script>, <style>, <image>, <foreignObject>, <a>, <text>, enlaces externos (todo href empieza por "#"), atributos on*, data: y url() que no apunte a un id propio. Usa atributos de presentación (fill, stroke, opacity…), no CSS. Máximo 30 KB: dibuja con pocas formas bien elegidas, no con cientos de puntos.`;

/** Contrato de los personajes (sin los ejemplos): lo usan la API y la cola en local (scripts/cola.mjs). */
export const CONTRATO_PERSONAJE = `## Contrato (el programa depende de él)
- <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800">: el personaje de cintura para arriba, de frente, centrado, con los hombros entre x≈100 y x≈500 y el cuerpo llegando al borde inferior (y=800).
- Exactamente cinco grupos hijos directos de <svg>, en este orden (antes solo puede haber un <defs>):
  1. <g id="pelo-detras">: el pelo que queda detrás de la cabeza y los hombros.
  2. <g id="cuerpo">: cuello, torso con su ropa, accesorios y, al final, la cabeza: un óvalo de piel SIN RASGOS exactamente <ellipse cx="300" cy="260" rx="90" ry="110" fill="(color de piel)"/>. Puede llevar orejas (detrás del óvalo) y alguna sombra suave sobre el cuello o la mandíbula. Sin brazos: el torso entero, también los costados que tapan los brazos (cuando el programa levante un brazo, se verá lo que hay debajo).
  3. <g id="brazo-izq">: el brazo de la izquierda del dibujo, colgando relajado junto al cuerpo, del hombro al codo. El programa lo gira por el hombro, en (160, 490), y por el codo, en (140, 650): empieza con un círculo de radio ~34 centrado en el hombro y acaba redondeado en el codo. Dentro, como último hijo, <g id="antebrazo-izq">: un círculo de radio ~31 centrado en el codo (140, 650), el antebrazo hasta la muñeca (138, 790) y la mano abierta colgando por debajo, con los dedos hacia abajo (aunque pase de y=800).
  4. <g id="brazo-der">: igual, simétrico: hombro (440, 490), codo (460, 650), muñeca (462, 790), con <g id="antebrazo-der"> dentro.
  5. <g id="pelo-delante">: flequillo, mechones y peinado que van por delante de la cara.
- Brazos: manga del color de la ropa con su sombra (o piel, si va sin mangas), puño si lo lleva y mano del color de la piel. Unos 65 de ancho en el hombro y 48 en la muñeca, bien centrados en la línea hombro-codo-muñeca, sin nada del brazo fuera de esos grupos. Siempre colgando: nada de brazos cruzados, manos en la cintura o en los bolsillos (los gestos los hace el programa).
- La cara no lleva ojos, cejas, nariz, boca, pestañas, maquillaje ni colorete: los dibuja el programa entre "cuerpo" y "pelo-delante" y los anima.
- El pelo de delante NO puede entrar en la zona de los rasgos: el rectángulo x 222-378, y 196-372. El flequillo acaba por encima de y=196 en esa franja y los mechones laterales quedan fuera de x 222-378.
- ${PROHIBIDO}

## Camiseta con texto
Si se pide, el personaje lleva una camiseta lisa en la que el programa escribe un texto en el pecho: deja la zona del pecho (x 180-420, y 540-650) de un solo color, sin estampados, collares largos ni pelo por delante.

## ${ESTILO}`;

const sistemaPersonaje = (ej) => `Eres ilustradora de una serie de historias animadas para TikTok. Dibujas personajes en SVG escrito a mano que luego anima un programa.

${CONTRATO_PERSONAJE}

## Ejemplos de la serie (respeta el contrato igual que ellos)
${ej.personajes.map((s, i) => `Ejemplo ${i + 1}:\n${s}`).join("\n\n")}`;

/** Contrato de los fondos (sin el ejemplo). */
export const CONTRATO_FONDO = `## Contrato
- <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 1920">. El vídeo es vertical (1080×1920) y enseña la franja central x 180-1260; los paneos llegan a ver de x 30 a x 1410, así que todo el ancho tiene que estar dibujado y sin bordes vacíos.
- Los personajes tapan casi toda la mitad de abajo: lo importante del lugar (ventanas, muebles característicos, paisaje) tiene que verse entre y 150 e y 1050. Abajo, suelo o terreno.
- Sin personas, siluetas humanas, animales protagonistas ni texto o letreros legibles.
- ${PROHIBIDO}

## ${ESTILO}`;

const sistemaFondo = (ej) => `Eres ilustradora de escenarios de una serie de historias animadas para TikTok. Dibujas fondos en SVG escrito a mano.

${CONTRATO_FONDO}

## Ejemplo de la serie
${ej.fondo}`;

const ESQUEMA_SVG = {
  type: "object",
  additionalProperties: false,
  required: ["svg"],
  properties: { svg: { type: "string", description: "El SVG completo" } },
};

const ESQUEMA_REVISION = {
  type: "object",
  additionalProperties: false,
  required: ["ok", "problemas"],
  properties: {
    ok: { type: "boolean" },
    problemas: { type: "string", description: "Qué hay que corregir, o \"\" si está bien" },
  },
};

/** Con la imagen de los brazos en movimiento, un veredicto aparte para ellos. */
const ESQUEMA_REVISION_BRAZOS = {
  ...ESQUEMA_REVISION,
  required: [...ESQUEMA_REVISION.required, "brazosOk", "problemasBrazos"],
  properties: {
    ...ESQUEMA_REVISION.properties,
    brazosOk: { type: "boolean", description: "Si los brazos se ven bien en las cuatro poses de la segunda imagen" },
    problemasBrazos: { type: "string", description: "Qué falla en los brazos, o \"\" si están bien" },
  },
};

const imagen = async (png) => ({ type: "image", source: { type: "base64", media_type: "image/png", data: (await fs.readFile(png)).toString("base64") } });

/**
 * Claude mira el fotograma de prueba y dice si se puede publicar. Con `pngBrazos` (el personaje en
 * varias poses) juzga también los brazos articulados, aparte.
 */
const revisar = async ({ png, pngBrazos, contexto, criterios, criteriosBrazos = [], etiqueta }) => {
  const imagenes = [await imagen(png), ...(pngBrazos ? [await imagen(pngBrazos)] : [])];
  const { datos } = await pedir({
    tarea: "dibujos",
    system:
      "Revisas ilustraciones para una serie animada de TikTok antes de publicarlas. Apruebas lo que se ve bien aunque no sea perfecto; rechazas solo por problemas claros y visibles. Sé concreto al describir qué corregir.",
    messages: [
      {
        role: "user",
        content: [
          ...imagenes,
          {
            type: "text",
            text:
              `${contexto}\n\nComprueba:\n${criterios.map((c, i) => `${i + 1}. ${c}`).join("\n")}` +
              (pngBrazos ? `\n\nEn la segunda imagen (brazosOk), comprueba:\n${criteriosBrazos.map((c, i) => `${i + 1}. ${c}`).join("\n")}` : ""),
          },
        ],
      },
    ],
    schema: pngBrazos ? ESQUEMA_REVISION_BRAZOS : ESQUEMA_REVISION,
    effort: "medium",
    maxTokens: 16000,
    etiqueta,
  });
  return datos;
};

const datosPersonaje = (c, svg, i = 0) => ({
  id: c.id,
  nombre: c.name,
  color: COLORES_NOMBRE[i % COLORES_NOMBRE.length],
  colores: c.colors,
  genero: c.gender === "male" ? "male" : "female",
  animal: c.kind === "animal",
  camiseta: c.shirtText ?? null,
  svg,
  brazos: tieneBrazos(svg),
});

/**
 * Dibuja un SVG con Claude, con hasta INTENTOS pasando por las tres validaciones. `probar` puede
 * decir que, aunque no está del todo bien, vale como plan B: si ningún intento sale bien, se usa
 * el último plan B. Devuelve { svg, planB } o null.
 */
const dibujar = async ({ system, pedido, validarContrato, probar, etiqueta }) => {
  const messages = [{ role: "user", content: pedido }];
  let planB = null;
  for (let intento = 1; intento <= INTENTOS; intento++) {
    let respuesta;
    try {
      respuesta = await pedir({ tarea: "dibujos", system, messages, schema: ESQUEMA_SVG, effort: "high", maxTokens: 64000, etiqueta: `${etiqueta} ${intento}` });
    } catch (e) {
      console.warn(`  ${etiqueta}: ${e.message}`);
      continue;
    }
    const svg = respuesta.datos.svg.trim();
    let problemas = validarContrato(svg);
    if (!problemas.length) {
      try {
        const r = await probar(svg, intento);
        if (!r.ok) problemas = [r.problemas || "La revisión visual no lo aprueba"];
        if (!r.ok && r.planB) planB = svg;
      } catch (e) {
        problemas = [`No se pudo renderizar: ${e.message.split("\n")[0]}`];
      }
    }
    if (!problemas.length) return { svg, planB: false };
    console.warn(`  ${etiqueta} (intento ${intento}) no vale:\n    - ${problemas.join("\n    - ")}`);
    messages.push(
      { role: "assistant", content: respuesta.mensaje.content },
      { role: "user", content: `Hay que corregirlo:\n- ${problemas.join("\n- ")}\n\nDevuelve el SVG completo corregido.` },
    );
  }
  return planB ? { svg: planB, planB: true } : null;
};

/** Lo que se le pide a quien dibuja un personaje (va después de CONTRATO_PERSONAJE). */
export const pedidoPersonaje = (c, historia) => {
  const otros = historia.characters.filter((o) => o.id !== c.id).map((o) => `${o.name}: ${o.description}`);
  return `Dibuja a ${c.name} para la historia «${historia.title}» (${historia.setting}).

${c.description}
Género: ${c.gender === "male" ? "hombre" : "mujer"}. Colores: piel ${c.colors.skin}, pelo ${c.colors.hair}, ropa ${c.colors.outfit}.
Es una persona: aunque la descripción mencione algún animal, dibuja siempre a una persona.${c.shirtText ? `\nLleva una camiseta lisa de color ${c.colors.outfit}: el programa escribirá «${c.shirtText}» en el pecho, así que deja esa zona despejada.` : ""}

Tiene que distinguirse de un vistazo de los demás personajes:
${otros.map((o) => `- ${o}`).join("\n")}`;
};

export const pedidoFondo = (f, historia) => `Dibuja este escenario para la historia «${historia.title}» (${historia.setting}):\n\n${f.description}`;

/** Qué se comprueba al mirar el fotograma de prueba de un personaje (RevisionPersonaje). */
export const revisionPersonaje = (c) => ({
  contexto: `Ilustración de ${c.name} para una serie animada. Descripción: ${c.description}\nLos ojos, cejas, nariz y boca los dibuja el programa encima de la cara (aquí con expresión neutra)${c.shirtText ? `, y también el texto «${c.shirtText}» del pecho` : ""}.`,
  criterios: [
    "Es una persona (no un animal, una criatura ni un objeto con cara) de cintura para arriba, sin formas rotas, piezas flotando o partes cortadas raras.",
    "La cara está en su sitio y los rasgos quedan bien colocados; el pelo no tapa ojos, cejas ni boca.",
    "Encaja con la descripción (pelo, ropa, colores y edad aproximada).",
    c.shirtText
      ? `Estilo de ilustración plana, limpio y apto para todos los públicos. El único texto es «${c.shirtText}» en el pecho, y se lee bien.`
      : "Estilo de ilustración plana, limpio y apto para todos los públicos, sin texto.",
  ],
  criteriosBrazos: [
    "Es el mismo personaje moviendo los brazos: tapándose la cara, con la mano en la boca, señalando a la derecha con el brazo estirado y la mano abierta (no hace falta el índice) y con las manos en la cintura.",
    "En todas las poses los brazos siguen unidos al hombro y al codo, sin huecos, codos rotos ni piezas sueltas, y al final de cada brazo hay una mano.",
    "Donde el brazo se ha levantado, el costado del cuerpo se ve entero (sin un hueco ni una manga pintada en el torso).",
  ],
});

/** Qué se comprueba al mirar el fotograma de prueba de un fondo (RevisionFondo). */
export const revisionFondo = (f) => ({
  contexto: `Fondo de escena para una serie animada vertical. Descripción: ${f.description}\nEl vídeo enseña la franja central y los personajes taparán la mitad de abajo.`,
  criterios: [
    "Se ve bien y se entiende qué lugar es, sin formas rotas ni zonas vacías raras.",
    "Encaja con la descripción.",
    "No hay personas ni texto.",
    "Estilo de ilustración plana, coherente y apto para todos los públicos.",
  ],
});

/**
 * Fotogramas de prueba de un personaje: `<base>.png` y, si tiene los brazos aparte,
 * `<base>-brazos.png` con cuatro poses. Devuelve { png, pngBrazos } (pngBrazos null si no hay brazos).
 */
export const fotogramasPersonaje = async ({ c, indice, svg, serveUrl, base }) => {
  const inputProps = { personaje: datosPersonaje(c, svg, indice) };
  const png = await renderizarFotograma({ serveUrl, id: "RevisionPersonaje", inputProps, salida: `${base}.png` });
  const pngBrazos = tieneBrazos(svg)
    ? await renderizarFotograma({ serveUrl, id: "RevisionBrazos", inputProps, escala: 0.5, salida: `${base}-brazos.png` })
    : null;
  return { png, pngBrazos };
};

/** Fotograma de prueba de un fondo, a media escala. */
export const fotogramaFondo = ({ svg, serveUrl, salida }) =>
  renderizarFotograma({ serveUrl, id: "RevisionFondo", inputProps: { svg }, escala: 0.5, salida });

export const generarPersonaje = async ({ c, indice, historia, serveUrl, ej }) => {
  const dibujo = await dibujar({
    system: sistemaPersonaje(ej),
    pedido: pedidoPersonaje(c, historia),
    validarContrato: validarSvgPersonaje,
    etiqueta: `personaje ${c.id}`,
    probar: async (svg, intento) => {
      const { png, pngBrazos } = await fotogramasPersonaje({
        c,
        indice,
        svg,
        serveUrl,
        base: path.join(DIR_REVISION, `${historia.id}-${c.id}-${intento}`),
      });
      const r = await revisar({ png, pngBrazos, etiqueta: `revisión ${c.id}`, ...revisionPersonaje(c) });
      if (!r.ok) return r;
      // El personaje está bien: si los brazos no se mueven bien o no los dibujó aparte, vale como
      // plan B (con los brazos quietos), pero antes se pide que los corrija.
      if (!pngBrazos) return { ok: false, planB: true, problemas: "Faltan los brazos en sus grupos brazo-izq y brazo-der (con antebrazo-izq y antebrazo-der dentro), colgando con las articulaciones del contrato." };
      if (!r.brazosOk) return { ok: false, planB: true, problemas: `Los brazos no se ven bien al moverse: ${r.problemasBrazos || "revisa las articulaciones"}` };
      return r;
    },
  });
  if (dibujo) {
    const brazos = !dibujo.planB && tieneBrazos(dibujo.svg);
    if (dibujo.planB) console.warn(`  ${c.name}: vale el dibujo, pero sin gestos (brazos quietos)`);
    return { svg: dibujo.svg, respaldo: false, brazos };
  }
  console.warn(`  ${c.name}: se usa la silueta genérica`);
  return { svg: siluetaGenerica(c), respaldo: true, brazos: true };
};

export const generarFondo = async ({ f, historia, serveUrl, ej }) =>
  (await dibujar({
    system: sistemaFondo(ej),
    pedido: pedidoFondo(f, historia),
    validarContrato: validarSvgFondo,
    etiqueta: `fondo ${f.id}`,
    probar: async (svg, intento) => {
      const png = await fotogramaFondo({ svg, serveUrl, salida: path.join(DIR_REVISION, `${historia.id}-fondo-${f.id}-${intento}.png`) });
      return revisar({ png, etiqueta: `revisión fondo ${f.id}`, ...revisionFondo(f) });
    },
  }))?.svg ?? null;

/**
 * Guarda los dibujos de una historia: cada personaje en historias/<id>/personajes/ (con
 * `characters[].arms`: si puede gesticular) y cada fondo nuevo en la biblioteca global. Un fondo
 * sin dibujo se sustituye en sus escenas por el más parecido del catálogo.
 * `personajes`: { [id]: { svg, brazos } }; `fondos`: { [id]: svg o null }.
 * Devuelve la historia actualizada (no guarda historia.json).
 */
export const guardarAssets = async (historia, { personajes, fondos }) => {
  const dir = path.join(dirHistoria(historia.id), "personajes");
  await fs.mkdir(dir, { recursive: true });
  for (const c of historia.characters) {
    await fs.writeFile(path.join(dir, `${c.id}.svg`), personajes[c.id].svg);
    // Solo los que tienen brazos articulados que se mueven bien pueden hacer gestos.
    c.arms = personajes[c.id].brazos;
  }
  // Fondos nuevos: a la biblioteca global, o sustituidos por el más parecido.
  const catalogo = await leerJSON(CATALOGO_FONDOS);
  for (const f of historia.newBackgrounds) {
    const svg = fondos[f.id];
    if (svg) {
      await fs.writeFile(path.join(DIR_FONDOS, `${f.id}.svg`), svg);
      if (!catalogo.some((x) => x.id === f.id)) catalogo.push({ id: f.id, description: f.description, story: historia.id });
    } else {
      console.warn(`  fondo ${f.id}: se sustituye por ${f.closestExisting}`);
      f.replacedBy = f.closestExisting;
      for (const p of historia.parts) for (const e of p.scenes) if (e.background === f.id) e.background = f.closestExisting;
    }
  }
  await escribirJSON(CATALOGO_FONDOS, catalogo);
  historia.backgrounds = [...new Set(historia.parts.flatMap((p) => p.scenes.map((e) => e.background)))];
  return historia;
};

/**
 * Crea con Claude todo lo que necesita una historia nueva: un SVG por personaje (en
 * historias/<id>/personajes/) y los fondos nuevos (en la biblioteca global).
 * Si un fondo no sale, sus escenas pasan a usar el más parecido del catálogo.
 * Devuelve la historia, actualizada si hubo que sustituir algún fondo.
 */
export const generarAssets = async (historia) => {
  const serveUrl = await empaquetar();
  const ej = await ejemplos();

  const tareas = [
    ...historia.characters.map((c, indice) => async () => ({ tipo: "personaje", id: c.id, ...(await generarPersonaje({ c, indice, historia, serveUrl, ej })) })),
    ...historia.newBackgrounds.map((f) => async () => ({ tipo: "fondo", id: f.id, svg: await generarFondo({ f, historia, serveUrl, ej }) })),
  ];
  const resultados = await enParalelo(tareas, 9, (t) => t());
  const de = (tipo) => resultados.filter((r) => r.tipo === tipo);
  await guardarAssets(historia, {
    personajes: Object.fromEntries(de("personaje").map((r) => [r.id, r])),
    fondos: Object.fromEntries(de("fondo").map((r) => [r.id, r.svg])),
  });

  const respaldos = de("personaje").filter((r) => r.respaldo).map((r) => r.id);
  console.log(
    `  assets: ${historia.characters.length} personajes${respaldos.length ? ` (silueta genérica: ${respaldos.join(", ")})` : ""}, ` +
      `${historia.newBackgrounds.length} fondos nuevos`,
  );
  return historia;
};

if (esPrincipal(import.meta)) {
  // Prueba: node --env-file=.env scripts/assets.mjs <historia.json>   (genera los assets de esa historia)
  const ruta = process.argv[2];
  if (!ruta) {
    console.error("Uso: node --env-file=.env scripts/assets.mjs <ruta a historia.json>");
    process.exit(1);
  }
  const historia = await leerJSON(path.resolve(ruta));
  await generarAssets(historia);
  console.log(`Personajes en ${path.relative(process.cwd(), dirHistoria(historia.id))}/personajes; revisiones en salida/revision/`);
}
