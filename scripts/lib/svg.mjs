// Contrato de los SVG generados: comprobación estructural y silueta de respaldo.
import { XMLParser, XMLValidator } from "fast-xml-parser";

export const TAMANO_MAX = 32 * 1024;
const PROHIBIDOS = new Set(["script", "image", "foreignobject", "style", "a", "iframe", "video", "audio", "canvas", "embed", "object"]);
export const GRUPOS = ["pelo-detras", "cuerpo", "pelo-delante"];
/** Con brazos articulados: los dos brazos van entre "cuerpo" y "pelo-delante". */
export const GRUPOS_CON_BRAZOS = ["pelo-detras", "cuerpo", "brazo-izq", "brazo-der", "pelo-delante"];

/**
 * Articulaciones de los brazos (tienen que coincidir con src/brazos.ts): el programa gira cada
 * brazo por el hombro y el antebrazo por el codo.
 */
export const ARTICULACIONES = {
  izq: { hombro: [160, 490], codo: [140, 650], muneca: [138, 790] },
  der: { hombro: [440, 490], codo: [460, 650], muneca: [462, 790] },
};

const parser = new XMLParser({ ignoreAttributes: false, preserveOrder: true, attributeNamePrefix: "" });

const nombre = (nodo) => Object.keys(nodo).find((k) => k !== ":@");
const atributos = (nodo) => nodo[":@"] ?? {};

const recorrer = (nodos, fn, padres = []) => {
  for (const n of nodos) {
    const tag = nombre(n);
    if (!tag || tag === "#text" || tag === "#comment") continue;
    fn(tag, atributos(n), padres);
    if (Array.isArray(n[tag])) recorrer(n[tag], fn, [...padres, tag]);
  }
};

const comprobarComun = (svg, viewBox, { sinTexto }) => {
  const err = [];
  if (Buffer.byteLength(svg) > TAMANO_MAX) err.push(`Ocupa ${(Buffer.byteLength(svg) / 1024).toFixed(1)} KB y el máximo son 30 KB`);
  const valido = XMLValidator.validate(svg);
  if (valido !== true) return { err: [...err, `No es XML válido: ${valido.err?.msg ?? "error de sintaxis"} (línea ${valido.err?.line})`] };
  const arbol = parser.parse(svg);
  const raiz = arbol.find((n) => nombre(n) === "svg");
  if (!raiz) return { err: [...err, "El elemento raíz tiene que ser <svg>"] };
  const vb = (atributos(raiz).viewBox ?? "").trim().split(/[\s,]+/).join(" ");
  if (vb !== viewBox) err.push(`El viewBox tiene que ser "${viewBox}" (es "${vb}")`);

  recorrer(raiz.svg, (tag, attrs) => {
    const t = tag.toLowerCase();
    if (PROHIBIDOS.has(t)) err.push(`Elemento prohibido: <${tag}>`);
    if (sinTexto && (t === "text" || t === "tspan" || t === "textpath")) err.push(`No puede llevar texto (<${tag}>)`);
    for (const [k, v] of Object.entries(attrs)) {
      const valor = String(v);
      if (/^on/i.test(k)) err.push(`Atributo prohibido: ${k}`);
      if ((k === "href" || k === "xlink:href") && !valor.startsWith("#")) err.push(`Enlace externo prohibido: ${k}="${valor.slice(0, 40)}"`);
      if (/url\(\s*['"]?(?!#)/i.test(valor)) err.push(`Referencia externa prohibida en ${k}`);
      if (/javascript:|data:/i.test(valor)) err.push(`Valor prohibido en ${k}`);
      if (k === "style" && /@import|expression\(/i.test(valor)) err.push("Estilo prohibido");
    }
  });
  return { err, raiz };
};

/** ¿Tiene el SVG los brazos en sus grupos (brazo-izq y brazo-der hijos directos de <svg>)? */
export const tieneBrazos = (svg) => /<g\b[^>]*\bid="brazo-izq"/.test(svg) && /<g\b[^>]*\bid="brazo-der"/.test(svg);

/** Comprueba el contrato de un personaje. Devuelve la lista de problemas (vacía si cumple). */
export const validarSvgPersonaje = (svg) => {
  const { err, raiz } = comprobarComun(svg, "0 0 600 800", { sinTexto: true });
  if (!raiz) return [...new Set(err)];
  const hijos = raiz.svg.filter((n) => nombre(n) === "g").map((n) => atributos(n).id);
  const conBrazos = hijos.includes("brazo-izq") || hijos.includes("brazo-der");
  const grupos = conBrazos ? GRUPOS_CON_BRAZOS : GRUPOS;
  const orden = hijos.filter((id) => grupos.includes(id));
  for (const g of grupos) if (!orden.includes(g)) err.push(`Falta el grupo <g id="${g}"> como hijo directo de <svg>`);
  if (orden.length === grupos.length && orden.join() !== grupos.join()) err.push(`Los grupos tienen que ir en este orden: ${grupos.join(", ")}`);
  // Cada brazo lleva dentro su antebrazo (con la mano), que el programa gira por el codo.
  for (const lado of conBrazos ? ["izq", "der"] : []) {
    const brazo = raiz.svg.find((n) => nombre(n) === "g" && atributos(n).id === `brazo-${lado}`);
    let antebrazo = false;
    if (brazo) recorrer(brazo.g, (tag, a) => (antebrazo ||= tag === "g" && a.id === `antebrazo-${lado}`));
    if (brazo && !antebrazo) err.push(`El grupo "brazo-${lado}" tiene que llevar dentro <g id="antebrazo-${lado}"> con el antebrazo y la mano`);
  }
  const otros = raiz.svg.map(nombre).filter((t) => t && t !== "g" && t !== "defs" && t !== "#text" && t !== "#comment");
  if (otros.length) err.push(`Fuera de los grupos solo puede haber <defs> (hay ${[...new Set(otros)].join(", ")})`);

  // La cara: un óvalo de piel centrado en (300, 260) dentro de "cuerpo".
  const cuerpo = raiz.svg.find((n) => nombre(n) === "g" && atributos(n).id === "cuerpo");
  let cara = false;
  if (cuerpo) {
    recorrer(cuerpo.g, (tag, a) => {
      const cx = Number(a.cx);
      const cy = Number(a.cy);
      const rx = Number(tag === "circle" ? a.r : a.rx);
      const ry = Number(tag === "circle" ? a.r : a.ry);
      if ((tag === "ellipse" || tag === "circle") && Math.abs(cx - 300) <= 6 && Math.abs(cy - 260) <= 8 && rx >= 78 && rx <= 102 && ry >= 95 && ry <= 125) cara = true;
    });
  }
  if (!cara) err.push('Falta la cara: un <ellipse cx="300" cy="260" rx="90" ry="110"> de color piel dentro del grupo "cuerpo"');
  return [...new Set(err)];
};

export const validarSvgFondo = (svg) => {
  const { err } = comprobarComun(svg, "0 0 1440 1920", { sinTexto: true });
  return [...new Set(err)];
};

const oscurecer = (hex, t) => {
  const n = parseInt(String(hex).replace("#", "").slice(0, 6), 16);
  if (Number.isNaN(n)) return hex;
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - t)));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

/**
 * Los dos brazos articulados, colgando, con el contrato (grupos brazo-izq / antebrazo-izq…):
 * manga (o piel, si va de tirantes) del hombro a la muñeca, puño opcional y la mano abierta.
 * Lo usan la silueta de respaldo y los dibujos de referencia.
 */
export const brazosSvg = ({ piel, manga, puno = null }) => {
  const sombra = oscurecer(manga, 0.16);
  const borde = oscurecer(piel, 0.22);
  const uno = (lado) => {
    const { hombro: [sx, sy], codo: [ex, ey], muneca: [wx, wy] } = ARTICULACIONES[lado];
    const fuera = lado === "izq" ? -1 : 1;
    const dedos = [-17, -6, 5, 16].map((dx, i) => {
      const alto = [30, 35, 33, 26][i];
      return `<rect x="${wx + dx - 6}" y="${wy + 46}" width="12" height="${alto}" rx="6"/>`;
    }).join("");
    return `<g id="brazo-${lado}">
    <circle cx="${sx}" cy="${sy}" r="34" fill="${manga}"/>
    <path fill="${manga}" d="M${sx - 33} ${sy} L${ex - 31} ${ey} L${ex + 31} ${ey} L${sx + 33} ${sy} Z"/>
    <path fill="${sombra}" d="M${sx + fuera * 33} ${sy} L${ex + fuera * 31} ${ey} L${ex + fuera * 17} ${ey} L${sx + fuera * 17} ${sy} Z"/>
    <g id="antebrazo-${lado}">
      <circle cx="${ex}" cy="${ey}" r="31" fill="${manga}"/>
      <path fill="${manga}" d="M${ex - 30} ${ey} L${wx - 24} ${wy} L${wx + 24} ${wy} L${ex + 30} ${ey} Z"/>
      <path fill="${sombra}" d="M${ex + fuera * 30} ${ey} L${wx + fuera * 24} ${wy} L${wx + fuera * 12} ${wy} L${ex + fuera * 16} ${ey} Z"/>
      ${puno ? `<rect x="${wx - 26}" y="${wy - 18}" width="52" height="20" rx="6" fill="${puno}"/>` : ""}
      <g fill="${piel}" stroke="${borde}" stroke-width="2">${dedos}</g>
      <ellipse cx="${wx - fuera * 23}" cy="${wy + 24}" rx="9" ry="20" fill="${piel}" transform="rotate(${fuera * 22} ${wx - fuera * 23} ${wy + 24})"/>
      <path fill="${piel}" d="M${wx - 23} ${wy - 4} C${wx - 27} ${wy + 18} ${wx - 25} ${wy + 40} ${wx - 19} ${wy + 54} L${wx + 19} ${wy + 54} C${wx + 25} ${wy + 40} ${wx + 27} ${wy + 18} ${wx + 23} ${wy - 4} Z"/>
    </g>
  </g>`;
  };
  return `${uno("izq")}\n  ${uno("der")}`;
};

/**
 * Respaldo cuando un personaje no pasa la validación: una silueta genérica
 * dibujada por código con los colores de su descripción. Cumple el contrato, con brazos.
 */
export const siluetaGenerica = ({ colors, gender }) => {
  const piel = colors?.skin ?? "#e0ac85";
  const pelo = colors?.hair ?? "#3b2418";
  const ropa = colors?.outfit ?? "#7a1f3d";
  const mujer = gender !== "male";
  const peloDetras = mujer
    ? `<path fill="${pelo}" d="M300 120 C214 116 160 176 157 256 C154 330 148 392 132 452 C120 502 128 560 152 598 L448 598 C472 560 480 502 468 452 C452 392 446 330 443 256 C440 176 386 116 300 120 Z"/>`
    : `<path fill="${pelo}" d="M300 126 C222 124 194 180 198 250 C200 276 206 292 212 304 L388 304 C394 292 400 276 402 250 C406 180 378 124 300 126 Z"/>`;
  const peloDelante = mujer
    ? `<path fill="${pelo}" d="M300 122 C236 120 198 156 196 214 C210 190 250 172 300 168 C350 172 390 190 404 214 C402 156 364 120 300 122 Z"/>`
    : `<path fill="${pelo}" d="M206 222 C198 164 238 118 302 114 C362 112 406 148 398 222 C388 196 360 178 300 174 C250 174 222 190 212 226 Z"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800">
  <g id="pelo-detras">${peloDetras}</g>
  <g id="cuerpo">
    <path fill="${piel}" d="M264 330 L264 425 L336 425 L336 330 Z"/>
    <path fill="${ropa}" d="M264 412 C214 420 160 430 136 464 C124 492 128 560 130 640 L130 800 L470 800 L470 640 C472 560 476 492 464 464 C440 430 386 420 336 412 C324 440 276 440 264 412 Z"/>
    <ellipse cx="300" cy="260" rx="90" ry="110" fill="${piel}"/>
  </g>
  ${brazosSvg({ piel, manga: ropa })}
  <g id="pelo-delante">${peloDelante}</g>
</svg>
`;
};
