// Marca como publicada la parte que acaba de generar diario.mjs (salida/estado.json).
// El workflow lo ejecuta solo después de subir el artefacto.
import { leerJSON } from "./lib/archivos.mjs";
import { configHorario } from "./lib/config.mjs";
import { fechaLocal, franjaDe, franjaDeTexto } from "./lib/dia.mjs";
import { guardarRegistro, leerRegistro } from "./lib/registro.mjs";
import { ESTADO } from "./lib/rutas.mjs";

const estado = await leerJSON(ESTADO);
const registro = await leerRegistro();
const entrada = registro.stories.find((s) => s.id === estado.historia);
if (!entrada) throw new Error(`La historia ${estado.historia} no está en el registro`);

if (entrada.published.some((p) => p.part === estado.parte)) {
  console.log(`La parte ${estado.parte} de «${entrada.title}» ya estaba marcada.`);
} else {
  const { horas, zona } = configHorario();
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, FRANJA } = process.env;
  // La franja la decidió toca-hoy.mjs al empezar (el render puede acabar ya fuera de ella).
  // En local, o lanzado a mano fuera de toda franja, la de ahora o ninguna (hora: null).
  const ahora = new Date();
  const franja = franjaDeTexto(FRANJA) ?? franjaDe(ahora, horas, zona);
  entrada.published.push({
    part: estado.parte,
    date: franja?.dia ?? fechaLocal(ahora, zona),
    hora: franja?.hora ?? null,
    // Instante real: ordena las publicaciones para turnar las historias (registro.mjs, planificar).
    at: ahora.toISOString(),
    run: GITHUB_RUN_ID ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}` : null,
  });
  entrada.published.sort((a, b) => a.part - b.part);
  if (entrada.published.length >= entrada.parts) entrada.status = "finished";
  await guardarRegistro(registro);
  console.log(
    `Publicada la parte ${estado.parte} de ${entrada.parts} de «${entrada.title}»` +
      (entrada.status === "finished" ? ". Historia terminada: deja sitio para empezar otra." : "."),
  );
}
