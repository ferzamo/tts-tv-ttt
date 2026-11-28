// Prepara salida/props.json para `npm run studio`:
// - si hay audio generado (salida/ultimo.json + tiempos.json), usa esa historia y parte;
// - si no, la historia de ejemplo con tiempos simulados.
// Se reconstruye en cada arranque para que los cambios en historia.json o en los SVG se vean.
import path from "node:path";
import { escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { construirProps } from "./lib/props.mjs";
import { DIR_EJEMPLO, PROPS, RAIZ, TIEMPOS, ULTIMO } from "./lib/rutas.mjs";
import { tiemposSimulados } from "./lib/tiempos.mjs";

let datos;
const ultimo = (await existe(TIEMPOS)) ? await leerJSON(ULTIMO, null) : null;
if (ultimo && !process.argv.includes("--ejemplo")) {
  const dir = path.join(RAIZ, ultimo.dir);
  const historia = await leerJSON(path.join(dir, "historia.json"));
  datos = await construirProps({ historia, numeroParte: ultimo.parte, tiempos: await leerJSON(TIEMPOS), dir });
  console.log(`Studio: «${historia.title}», parte ${ultimo.parte}, con el último audio generado.`);
} else {
  const historia = await leerJSON(path.join(DIR_EJEMPLO, "historia.json"));
  const parte = historia.parts[0];
  datos = await construirProps({ historia, numeroParte: parte.part, tiempos: tiemposSimulados(parte), dir: DIR_EJEMPLO });
  console.log("Studio: historia de ejemplo con tiempos simulados (sin audio).");
}
await escribirJSON(PROPS, datos);
