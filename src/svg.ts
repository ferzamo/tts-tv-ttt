// Utilidades para incrustar los SVG generados dentro de la plantilla.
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
