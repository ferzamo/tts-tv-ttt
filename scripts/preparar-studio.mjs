// Prepara salida/props.json para `npm run studio`:
// - si hay audio generado (salida/ultimo.json + tiempos.json), usa esa historia y parte;
// - si no, la siguiente parte de la historia en curso con tiempos simulados (sin audio).
// Se reconstruye en cada arranque para que los cambios en historia.json o en los SVG se vean.
import path from "node:path";
import { escribirJSON, existe, leerJSON } from "./lib/archivos.mjs";
import { construirProps } from "./lib/props.mjs";
import { historiasEnCurso, leerRegistro, planificar, siguienteParte } from "./lib/registro.mjs";
import { PROPS, RAIZ, TIEMPOS, ULTIMO, dirHistoria } from "./lib/rutas.mjs";
import { tiemposSimulados } from "./lib/tiempos.mjs";

const ultimo = (await existe(TIEMPOS)) ? await leerJSON(ULTIMO, null) : null;
let datos = null;
if (ultimo && (await existe(path.join(RAIZ, ultimo.dir, "historia.json")))) {
  const dir = path.join(RAIZ, ultimo.dir);
  const historia = await leerJSON(path.join(dir, "historia.json"));
  datos = await construirProps({ historia, numeroParte: ultimo.parte, tiempos: await leerJSON(TIEMPOS), dir });
  console.log(`Studio: «${historia.title}», parte ${ultimo.parte}, con el último audio generado.`);
} else {
  // La que toca en el próximo vídeo; si tocara empezar una nueva, la primera en curso.
  const registro = await leerRegistro();
  const entrada = planificar(registro).entrada ?? historiasEnCurso(registro).find((s) => siguienteParte(s)) ?? null;
  if (entrada) {
    const dir = dirHistoria(entrada.id);
    const historia = await leerJSON(path.join(dir, "historia.json"));
    const numeroParte = siguienteParte(entrada) ?? 1;
    const parte = historia.parts.find((p) => p.part === numeroParte);
    datos = await construirProps({ historia, numeroParte, tiempos: tiemposSimulados(parte), dir });
    console.log(`Studio: «${historia.title}», parte ${numeroParte}, con tiempos simulados (sin audio).`);
  } else {
    console.log("Studio: no hay audio generado ni historia en curso; ejecuta `npm run diario` primero.");
  }
}
if (datos) await escribirJSON(PROPS, datos);
