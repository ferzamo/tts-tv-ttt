// Marca como publicada la parte que acaba de generar diario.mjs (salida/estado.json).
// El workflow lo ejecuta solo después de subir el artefacto.
import { leerJSON } from "./lib/archivos.mjs";
import { configHorario } from "./lib/config.mjs";
import { diaLogico } from "./lib/dia.mjs";
import { guardarRegistro, leerRegistro } from "./lib/registro.mjs";
import { ESTADO } from "./lib/rutas.mjs";

const estado = await leerJSON(ESTADO);
const registro = await leerRegistro();
const entrada = registro.stories.find((s) => s.id === estado.historia);
if (!entrada) throw new Error(`La historia ${estado.historia} no está en el registro`);

if (entrada.published.some((p) => p.part === estado.parte)) {
  console.log(`La parte ${estado.parte} de «${entrada.title}» ya estaba marcada.`);
} else {
  const { hora, zona } = configHorario();
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  entrada.published.push({
    part: estado.parte,
    // Mismo "día" que usa toca-hoy.mjs para saber si hoy ya hay vídeo.
    date: diaLogico(new Date(), hora, zona),
    run: GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : null,
  });
  entrada.published.sort((a, b) => a.part - b.part);
  if (entrada.published.length >= entrada.parts) entrada.status = "finished";
  await guardarRegistro(registro);
  console.log(
    `Publicada la parte ${estado.parte} de ${entrada.parts} de «${entrada.title}»` +
      (entrada.status === "finished" ? ". Historia terminada: mañana empieza otra." : "."),
  );
}
