// Borra del historial de Actions las ejecuciones programadas que no hicieron nada.
//
// Como GitHub se salta muchas ejecuciones del cron, el workflow se despierta cada 5 minutos
// y casi siempre termina en "¿Toca hoy?" sin generar nada: sin limpiar, la pestaña Actions se
// llenaría de cientos de ejecuciones vacías y costaría encontrar las que tienen vídeo.
//
// Solo borra ejecuciones del cron (no las lanzadas a mano), terminadas hace más de una hora,
// que duraron menos de 2 minutos (las que generan vídeo tardan bastante más) y que acabaron
// bien o canceladas (las que se quedan en cola detrás de un render). Nunca las que fallaron.
// Lo ejecuta el workflow con su GITHUB_TOKEN (permiso actions: write); si falla, no pasa nada.
import { esPrincipal } from "./lib/rutas.mjs";

const UNA_HORA = 3600_000;
const DURACION_MAX = 120_000;
const MAX_BORRADOS = 40;

/** ¿Es una ejecución programada vacía que se puede borrar? */
export const esVacia = (run, ahora = Date.now(), actual = null) => {
  if (run.id === actual || run.event !== "schedule" || run.status !== "completed") return false;
  if (!["success", "cancelled", "skipped"].includes(run.conclusion)) return false;
  const inicio = Date.parse(run.run_started_at ?? run.created_at);
  const fin = Date.parse(run.updated_at);
  return ahora - fin > UNA_HORA && fin - inicio < DURACION_MAX;
};

const api = async (ruta, { method = "GET" } = {}) => {
  const r = await fetch(`${process.env.GITHUB_API_URL ?? "https://api.github.com"}${ruta}`, {
    method,
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
    },
  });
  if (!r.ok) throw new Error(`${method} ${ruta}: HTTP ${r.status}`);
  return r.status === 204 ? null : r.json();
};

export const limpiar = async () => {
  const repo = process.env.GITHUB_REPOSITORY;
  const workflow = process.env.WORKFLOW_ARCHIVO ?? "diario.yml";
  const actual = Number(process.env.GITHUB_RUN_ID) || null;
  const { workflow_runs: runs } = await api(
    `/repos/${repo}/actions/workflows/${workflow}/runs?event=schedule&status=completed&per_page=100`,
  );
  const vacias = runs.filter((r) => esVacia(r, Date.now(), actual)).slice(0, MAX_BORRADOS);
  for (const r of vacias) await api(`/repos/${repo}/actions/runs/${r.id}`, { method: "DELETE" });
  console.log(`Ejecuciones vacías borradas: ${vacias.length}.`);
};

if (esPrincipal(import.meta)) {
  try {
    await limpiar();
  } catch (e) {
    console.warn(`No se pudo limpiar el historial: ${e.message}`);
  }
}
