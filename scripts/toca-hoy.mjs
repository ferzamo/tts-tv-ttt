// ¿Toca generar el vídeo ahora? Lo ejecuta cada hora el primer job del workflow,
// con un checkout mínimo (scripts/ e historias/registro.json), sin npm ci.
//
// Toca si la hora local en ZONA_HORARIA está entre HORA_GENERACION y HORA_GENERACION + 2
// y hoy todavía no se ha publicado ninguna parte. Lanzado a mano, toca siempre.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configHorario } from "./lib/config.mjs";
import { VENTANA_HORAS, diaLogico, horasDesdeInicio } from "./lib/dia.mjs";

const REGISTRO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "historias", "registro.json");

export const decidir = ({ ahora, hora, zona, registro, evento }) => {
  if (evento === "workflow_dispatch") return { toca: true, motivo: "lanzado a mano" };
  const desde = horasDesdeInicio(ahora, hora, zona);
  if (desde > VENTANA_HORAS) return { toca: false, motivo: `fuera de la ventana (${hora}:00-${(hora + VENTANA_HORAS) % 24}:59 en ${zona})` };
  const dia = diaLogico(ahora, hora, zona);
  const hecho = registro.stories.some((s) => s.published.some((p) => p.date === dia));
  return hecho ? { toca: false, motivo: `el vídeo del ${dia} ya está publicado` } : { toca: true, motivo: `toca el vídeo del ${dia}` };
};

const principal = path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url);
if (principal) {
  const { hora, zona } = configHorario();
  let registro = { stories: [] };
  try {
    registro = JSON.parse(await fs.readFile(REGISTRO, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const { toca, motivo } = decidir({ ahora: new Date(), hora, zona, registro, evento: process.env.EVENTO });
  console.log(`${toca ? "Toca generar" : "No toca"}: ${motivo}.`);
  if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, `toca=${toca}\n`);
}
