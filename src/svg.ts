// Utilidades para incrustar los SVG generados dentro de la plantilla.
import { colorSvg, distanciaColor, luminosidad, oscurecer } from "./color";
//
// Varios SVG conviven en el mismo documento (dos personajes, dos fondos durante un
// fundido), así que cada `id` se prefija para que un `url(#cielo)` de un fondo no
// apunte al degradado de otro.

const REF_URL = /url\(\s*#([^)\s]+)\s*\)/g;

const prefijarIds = (raiz: Element, prefijo: string) => {
  const mapa = new Map<string, string>();
  raiz.querySelectorAll("[id]").forEach((el) => {
    const viejo = el.getAttribute("id")!;
    const nuevo = `${prefijo}-${viejo}`;
    mapa.set(viejo, nuevo);
    el.setAttribute("id", nuevo);
  });
  if (mapa.size === 0) return;
  const todos = [raiz, ...Array.from(raiz.querySelectorAll("*"))];
  for (const el of todos) {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name === "id") continue;
      let valor = attr.value;
      if ((attr.name === "href" || attr.name === "xlink:href") && valor.startsWith("#")) {
        const nuevo = mapa.get(valor.slice(1));
        if (nuevo) valor = `#${nuevo}`;
      } else if (valor.includes("url(")) {
        valor = valor.replace(REF_URL, (m, id) => (mapa.has(id) ? `url(#${mapa.get(id)})` : m));
      }
      if (valor !== attr.value) el.setAttribute(attr.name, valor);
    }
  }
};

const parsear = (svg: string): Element => {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const raiz = doc.documentElement;
  if (raiz.nodeName !== "svg" || doc.querySelector("parsererror")) {
    throw new Error("SVG inválido");
  }
  return raiz;
};

const serializar = (nodos: Node[]) => {
  const s = new XMLSerializer();
  return nodos.map((n) => s.serializeToString(n)).join("");
};

/** Un brazo articulado: el brazo hasta el codo y, aparte, el antebrazo con la mano. */
export type BrazoSvg = { brazo: string; antebrazo: string };

export type PartesPersonaje = {
  /** Todo lo que no es uno de los grupos (defs, degradados…). */
  defs: string;
  peloDetras: string;
  cuerpo: string;
  peloDelante: string;
  /** Brazos en grupos propios (personajes con brazos articulados); ausentes en los demás. */
  brazos: { izq?: BrazoSvg; der?: BrazoSvg };
};

const cache = new Map<string, PartesPersonaje>();

/** Divide el SVG de un personaje en sus tres capas, con los ids prefijados. */
export const partirPersonaje = (svg: string, prefijo: string): PartesPersonaje => {
  const clave = `${prefijo}\u0000${svg}`;
  const guardado = cache.get(clave);
  if (guardado) return guardado;

  const raiz = parsear(svg);
  prefijarIds(raiz, prefijo);
  const grupo = (id: string) => raiz.querySelector(`#${prefijo}-${id}`);
  const peloDetras = grupo("pelo-detras");
  const cuerpo = grupo("cuerpo");
  const peloDelante = grupo("pelo-delante");
  const brazoIzq = grupo("brazo-izq");
  const brazoDer = grupo("brazo-der");
  const grupos = new Set([peloDetras, cuerpo, peloDelante, brazoIzq, brazoDer]);
  const resto = Array.from(raiz.childNodes).filter(
    (n) => n.nodeType === 1 && !grupos.has(n as Element),
  );
  /** El antebrazo se saca de su brazo para poder girarlo aparte, por el codo. */
  const partirBrazo = (g: Element | null, lado: string): BrazoSvg | undefined => {
    if (!g) return undefined;
    const antebrazo = g.querySelector(`[id="${prefijo}-antebrazo-${lado}"]`);
    antebrazo?.remove();
    return { brazo: serializar([g]), antebrazo: antebrazo ? serializar([antebrazo]) : "" };
  };
  const partes: PartesPersonaje = {
    defs: serializar(resto),
    peloDetras: peloDetras ? serializar([peloDetras]) : "",
    cuerpo: cuerpo ? serializar([cuerpo]) : "",
    peloDelante: peloDelante ? serializar([peloDelante]) : "",
    brazos: { izq: partirBrazo(brazoIzq, "izq"), der: partirBrazo(brazoDer, "der") },
  };
  cache.set(clave, partes);
  return partes;
};

const cacheFondos = new Map<string, string>();

/** Devuelve el SVG de un fondo con ids prefijados y tamaño fijo 1440×1920. */
export const prepararFondo = (svg: string, prefijo: string): string => {
  const clave = `${prefijo}\u0000${svg}`;
  const guardado = cacheFondos.get(clave);
  if (guardado) return guardado;
  const raiz = parsear(svg);
  prefijarIds(raiz, prefijo);
  raiz.setAttribute("width", "1440");
  raiz.setAttribute("height", "1920");
  raiz.setAttribute("preserveAspectRatio", "xMidYMid slice");
  const html = serializar([raiz]);
  cacheFondos.set(clave, html);
  return html;
};

const cacheEspaldas = new Map<string, string>();

/** ¿Es un tono de la piel (más claro u oscuro, como sus sombras)? Mismo color, otra luz. */
const esTonoDePiel = (color: string, piel: string) => {
  const crom = (c: string) => {
    const n = parseInt(c.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const t = r + g + b || 1;
    return { r: r / t, g: g / t, l: t };
  };
  const a = crom(color);
  const b = crom(piel);
  const luz = a.l / b.l;
  return Math.abs(a.r - b.r) < 0.035 && Math.abs(a.g - b.g) < 0.035 && luz > 0.55 && luz < 1.3;
};

/** El relleno que se ve de una forma (el suyo o el que hereda); por defecto, negro. */
const rellenoDe = (el: Element, raiz: Element): string => {
  for (let e: Element | null = el; e && e !== raiz; e = e.parentElement) {
    const estilo = e.getAttribute("style")?.match(/(?:^|;)\s*fill\s*:\s*([^;]+)/)?.[1];
    const f = estilo ?? e.getAttribute("fill");
    if (f) return f.trim();
  }
  return "#000000";
};

const FORMAS = "path, rect, circle, ellipse, polygon, polyline, line";

/**
 * Tamaño aproximado de una forma (el de su caja). Infinity si no se puede saber (trazados con
 * coordenadas relativas): mejor tratarla como grande.
 */
const tamano = (el: Element) => {
  const n = (k: string) => Number(el.getAttribute(k)) || 0;
  if (el.tagName === "rect") return n("width") * n("height");
  if (el.tagName === "circle") return 4 * n("r") * n("r");
  if (el.tagName === "ellipse") return 4 * n("rx") * n("ry");
  const d = el.getAttribute("d") ?? el.getAttribute("points") ?? "";
  if (/[a-z]/.test(d.replace(/e-?\d/g, ""))) return Infinity;
  const num = d.match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
  const xs = num.filter((_, i) => i % 2 === 0);
  const ys = num.filter((_, i) => i % 2 === 1);
  return xs.length && ys.length ? (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) : 0;
};

/**
 * Color de la ropa vista de espaldas: el del vestuario de la historia si el dibujo lo usa; si no
 * (el dibujo no cuadra con los colores de la historia), el color que más ocupa en la ropa.
 */
export const colorDeEspalda = (cuerpo: string, piel: string, ropa: string): string => {
  const pielHex = colorSvg(piel) ?? "#e0ac85";
  const ropaHex = colorSvg(ropa) ?? "#7a1f3d";
  const raiz = parsear(`<svg xmlns="http://www.w3.org/2000/svg">${cuerpo}</svg>`);
  const pesos = new Map<string, number>();
  for (const el of Array.from(raiz.querySelectorAll(FORMAS))) {
    const c = colorSvg(rellenoDe(el, raiz));
    if (!c || esTonoDePiel(c, pielHex)) continue;
    if (distanciaColor(c, ropaHex) < 30) return ropaHex;
    const t = tamano(el);
    pesos.set(c, (pesos.get(c) ?? 0) + (Number.isFinite(t) ? t : 0));
  }
  return [...pesos.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ropaHex;
};

/** Por debajo de este tamaño (caja de unos 40×40), una pieza que no es piel es un detalle de delante. */
const DETALLE = 1600;

/**
 * Una parte del dibujo (el cuerpo o un brazo, ya partidos con partirPersonaje) vista de espaldas:
 * se queda la silueta. Lo que es de color piel (nuca, hombros, orejas, brazos al aire) se mantiene;
 * la ropa pasa al color de la espalda (las sombras, un poco más oscuras, para que tenga volumen),
 * y desaparecen los detalles de delante: piezas pequeñas (botones, colgantes), motivos repetidos
 * (estampados), collares y líneas. Las piezas grandes de delante (corbata, solapas, camisa) se
 * funden con la ropa al tomar su color.
 */
export const deEspaldas = (marcado: string, piel: string, ropa: string): string => {
  const clave = `${piel}\u0000${ropa}\u0000${marcado}`;
  const guardado = cacheEspaldas.get(clave);
  if (guardado !== undefined) return guardado;
  const raiz = parsear(`<svg xmlns="http://www.w3.org/2000/svg">${marcado}</svg>`);
  const pielHex = colorSvg(piel) ?? "#e0ac85";
  const ropaHex = colorSvg(ropa) ?? "#7a1f3d";
  const sombra = oscurecer(ropaHex, 0.2);
  // Los motivos repetidos (<use>: flores, botones, lentejuelas) son estampados de delante.
  for (const el of Array.from(raiz.querySelectorAll("use"))) el.remove();
  for (const el of Array.from(raiz.querySelectorAll(FORMAS))) {
    const f = rellenoDe(el, raiz);
    // Las líneas sin relleno (collares, costuras, clavículas) son de la parte de delante.
    if (f === "none" || f === "transparent" || el.tagName === "line" || el.tagName === "polyline") {
      el.remove();
      continue;
    }
    el.removeAttribute("stroke");
    const estilo = el.getAttribute("style");
    if (estilo) el.setAttribute("style", estilo.replace(/(?:^|;)\s*(fill|stroke)\s*:[^;]+/g, ""));
    const color = colorSvg(f);
    if (color && esTonoDePiel(color, pielHex)) {
      el.setAttribute("fill", color);
      continue;
    }
    // Las piezas pequeñas que no son piel (colgantes, botones, broches, pañuelos) son de delante.
    if (tamano(el) < DETALLE) {
      el.remove();
      continue;
    }
    el.setAttribute("fill", color !== null && luminosidad(color) < luminosidad(ropaHex) - 0.08 ? sombra : ropaHex);
  }
  const res = Array.from(raiz.childNodes).map((n) => new XMLSerializer().serializeToString(n)).join("");
  cacheEspaldas.set(clave, res);
  return res;
};
