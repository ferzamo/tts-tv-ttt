// Escribe ESTADO.md, el resumen de los vídeos: cuántos se han publicado (y cuántos llegaron a
// Telegram), cuántos esperan en la release "pendientes" (preparados en local) y qué partes solo
// tienen guion, historia por historia.
//
// Lo ejecuta el workflow cada vez que publica un vídeo y lo commitea con el estado. Solo lo
// commitea el workflow: así, como con registro.json, nunca choca con un push hecho en local.
// Sin dependencias de npm: el job de publicar no hace `npm ci`.
//
//   node scripts/resumen.mjs     (en local, con el token de `gh`) reescribe ESTADO.md
import fs from "node:fs/promises";
import path from "node:path";
import { leerJSON } from "./lib/archivos.mjs";
import { ordenarCola } from "./lib/cola.mjs";
import { configHorario } from "./lib/config.mjs";
import { clienteGitHub } from "./lib/github.mjs";
import { agruparAssets, assetsDe, estaPublicada, releasePendientes } from "./lib/pendientes.mjs";
import { leerRegistro } from "./lib/registro.mjs";
import { DIR_HISTORIAS, RESUMEN, dirHistoria, esPrincipal } from "./lib/rutas.mjs";
import { idTema, leerTemas } from "./lib/temas.mjs";

const lista = (ns) => (ns.length ? ns.join(", ") : "—");
const dias = (n, alDia) => `${(n / alDia).toFixed(1).replace(".", ",")} días`;
const partesDe = (n) => Array.from({ length: n }, (_, i) => i + 1);

/**
 * El Markdown de ESTADO.md.
 *   registro    historias/registro.json
 *   historias   [historia.json] de historias/ (para la cola y las que empiezan con un vídeo preparado)
 *   preparados  [{ historia, parte }] de la release, en el orden en que se publicarán
 *   temas       Map id → nombre del tema (temas.md)
 *   alDia       vídeos al día (las horas de HORAS_GENERACION)
 *   cuando      fecha y hora de la actualización, ya en texto
 */
export const resumir = ({ registro, historias, preparados, temas, alDia, cuando }) => {
  const nombreTema = (h) => {
    const id = idTema(h);
    return temas.get(id) ?? id.replace(/-/g, " ");
  };
  const vigentes = preparados.filter((p) => !estaPublicada(registro, p.historia, p.parte));
  const preparadas = (id) => vigentes.filter((p) => p.historia === id).map((p) => p.parte);

  // Las del registro y, detrás, las de la cola que empiezan con un vídeo ya preparado.
  const filas = registro.stories.map((s) => ({ ...s, preparadas: preparadas(s.id) }));
  for (const id of new Set(vigentes.map((p) => p.historia))) {
    if (filas.some((s) => s.id === id)) continue;
    const h = historias.find((x) => x.id === id);
    if (h) filas.push({ id, title: h.title, theme: idTema(h), parts: h.parts.length, status: "in-progress", published: [], preparadas: preparadas(id) });
  }
  const cola = ordenarCola(historias, { stories: filas });
  const soloGuion = (s) => partesDe(s.parts).filter((n) => !s.published.some((p) => p.part === n) && !s.preparadas.includes(n));

  const publicadas = filas.flatMap((s) => s.published);
  const enTelegram = publicadas.filter((p) => p.telegram === true).length;
  const enCurso = filas.filter((s) => s.status === "in-progress");
  const guionEnCurso = enCurso.reduce((n, s) => n + soloGuion(s).length, 0);
  const guionCola = cola.reduce((n, h) => n + h.parts.length, 0);
  const sinTelegram = (s) => s.published.filter((p) => p.telegram !== true).map((p) => p.part);
  const conTelegram = (s) => lista(s.published.map((p) => (p.telegram === true ? `${p.part}` : `${p.part} (sin Telegram)`)));

  const l = [];
  l.push("# Estado de los vídeos", "");
  l.push(`Actualizado el ${cuando}. Lo reescribe el workflow cada vez que publica un vídeo (\`scripts/resumen.mjs\`): no lo edites a mano.`, "");
  l.push("| | Vídeos |", "|---|---|");
  l.push(`| Publicados | **${publicadas.length}** |`);
  l.push(`| …que llegaron a Telegram | **${enTelegram}** |`);
  l.push(`| Con guion + audio + vídeo | **${publicadas.length + vigentes.length}**: ${publicadas.length} publicados + ${vigentes.length} preparados |`);
  l.push(`| Preparados en GitHub Releases (\`pendientes\`), esperando su franja | **${vigentes.length}** (${dias(vigentes.length, alDia)}) |`);
  l.push(`| Solo guion (y dibujos) | **${guionEnCurso + guionCola}** partes: ${guionEnCurso} de historias en curso + ${guionCola} de la cola (${dias(guionEnCurso + guionCola, alDia)}) |`);

  l.push("", "## En curso", "");
  if (enCurso.length) {
    l.push("| Historia | Tema | Publicadas | En Releases | Solo guion |", "|---|---|---|---|---|");
    for (const s of enCurso) {
      l.push(`| ${s.title} | ${nombreTema(s)} | ${conTelegram(s)} | ${lista(s.preparadas)} | ${lista(soloGuion(s))} |`);
    }
  } else l.push("Ninguna.");

  const terminadas = filas.filter((s) => s.status === "finished");
  if (terminadas.length) {
    l.push("", "## Terminadas", "");
    for (const s of terminadas) {
      const sin = sinTelegram(s);
      l.push(`- ${s.title} · ${nombreTema(s)} · ${s.parts} partes${sin.length ? ` (sin Telegram: ${lista(sin)})` : ""}`);
    }
  }

  const canceladas = filas.filter((s) => s.status === "cancelled");
  if (canceladas.length) {
    l.push("", "## Canceladas", "");
    for (const s of canceladas) {
      const nunca = partesDe(s.parts).filter((n) => !s.published.some((p) => p.part === n));
      l.push(`- ${s.title} · ${nombreTema(s)} · publicadas: ${conTelegram(s)}${nunca.length ? `; no saldrán: ${lista(nunca)}` : ""}`);
    }
  }

  l.push("", "## En la cola (solo guion)", "");
  if (cola.length) {
    l.push("En el orden en que empezarán:", "");
    cola.forEach((h, i) => l.push(`${i + 1}. ${h.title} · ${nombreTema(h)} · ${h.parts.length} partes`));
  } else l.push("Vacía: encola más con la skill `historia-para-la-cola` (si no, Actions inventará las nuevas con la API).");
  return `${l.join("\n")}\n`;
};

/** "1 dic 2026, 08:06 (Europe/Madrid)" */
const fechaYHora = (fecha, zona) =>
  `${new Intl.DateTimeFormat("es-ES", { timeZone: zona, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(fecha)} (${zona})`;

const leerHistorias = async () => {
  const historias = [];
  for (const d of await fs.readdir(DIR_HISTORIAS, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const h = await leerJSON(path.join(dirHistoria(d.name), "historia.json"), null);
    if (h?.id === d.name) historias.push(h);
  }
  return historias;
};

if (esPrincipal(import.meta)) {
  try {
    const gh = clienteGitHub();
    const { videos } = agruparAssets(await assetsDe(gh, await releasePendientes(gh)));
    const { horas, zona } = configHorario();
    const texto = resumir({
      registro: await leerRegistro(),
      historias: await leerHistorias(),
      preparados: videos.map(({ historia, parte }) => ({ historia, parte })),
      temas: new Map((await leerTemas()).map((t) => [t.id, t.nombre])),
      alDia: horas.length,
      cuando: fechaYHora(new Date(), zona),
    });
    await fs.writeFile(RESUMEN, texto);
    console.log(`ESTADO.md actualizado.\n\n${texto}`);
  } catch (e) {
    console.error(`No se pudo actualizar ESTADO.md: ${e.message}`);
    process.exit(1);
  }
}
