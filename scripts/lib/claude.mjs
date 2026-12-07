// Llamadas a la API de Claude: siempre en streaming (respuestas largas), con el
// fallback del servidor para rechazos y comprobando stop_reason antes de usar nada.
import Anthropic from "@anthropic-ai/sdk";
import { MODELOS_CLAUDE, exigir, modeloClaude } from "./config.mjs";

// Precio por millón de tokens, solo para el resumen de gasto (Haiku cobra más por encima de 100K
// tokens de entrada: para un resumen no hace falta afinar tanto).
const PRECIOS = {
  "claude-opus-5-5": { entrada: 4, salida: 20 },
  "claude-sonnet-5-5": { entrada: 2, salida: 10 },
  "claude-haiku-5-5": { entrada: 0.1, salida: 0.5 },
};
// Si los clasificadores rechazan la petición, el servidor la reintenta con el modelo recomendado.
// Haiku no tiene ese fallback.
const CON_FALLBACK = new Set(["claude-opus-5-5", "claude-sonnet-5-5"]);

let cliente;
const claude = () => {
  exigir("ANTHROPIC_API_KEY");
  cliente ??= new Anthropic({ maxRetries: 3 });
  return cliente;
};

export const gasto = { llamadas: 0, entrada: 0, salida: 0, dolares: 0 };
export const dolares = () => gasto.dolares;

export class ErrorClaude extends Error {}

/**
 * @param {object} o
 * @param {keyof import("./config.mjs").VARIABLES_MODELO} o.tarea  decide el modelo (MODELO_HISTORIA…)
 * @param {string} o.system
 * @param {import("@anthropic-ai/sdk").default.Beta.BetaMessageParam[]} o.messages
 * @param {object} [o.schema]  JSON Schema para la salida estructurada
 * @param {"low"|"medium"|"high"|"xhigh"|"max"} [o.effort]
 * @param {number} [o.maxTokens]
 * @param {string} o.etiqueta  para los logs
 * @returns {Promise<{ mensaje: object, texto: string, datos: any }>}
 */
export const pedir = async ({ tarea, system, messages, schema, effort = "high", maxTokens = 64000, etiqueta }) => {
  const modelo = MODELOS_CLAUDE[modeloClaude(tarea)];
  const inicio = Date.now();
  const stream = claude().beta.messages.stream({
    model: modelo,
    max_tokens: maxTokens,
    system,
    messages,
    thinking: { type: "adaptive" },
    output_config: { effort, ...(schema ? { format: { type: "json_schema", schema } } : {}) },
    ...(CON_FALLBACK.has(modelo) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
  });
  const mensaje = await stream.finalMessage();

  const entrada = (mensaje.usage.input_tokens ?? 0) + (mensaje.usage.cache_creation_input_tokens ?? 0);
  const salida = mensaje.usage.output_tokens ?? 0;
  gasto.llamadas++;
  gasto.entrada += entrada;
  gasto.salida += salida;
  gasto.dolares += (entrada * PRECIOS[modelo].entrada + salida * PRECIOS[modelo].salida) / 1e6;
  const segundos = ((Date.now() - inicio) / 1000).toFixed(0);
  console.log(
    `  claude [${etiqueta}] ${modelo}, ${segundos} s, ${mensaje.usage.input_tokens} in / ${mensaje.usage.output_tokens} out` +
      (mensaje.model !== modelo ? ` (servido por ${mensaje.model})` : ""),
  );

  if (mensaje.stop_reason === "refusal") {
    const d = mensaje.stop_details;
    throw new ErrorClaude(`Claude rechazó la petición [${etiqueta}]${d?.category ? ` (${d.category})` : ""}: ${d?.explanation ?? ""}`);
  }
  if (mensaje.stop_reason === "max_tokens") {
    throw new ErrorClaude(`La respuesta de Claude se cortó por max_tokens [${etiqueta}]`);
  }
  const texto = mensaje.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  let datos = null;
  if (schema) {
    try {
      datos = JSON.parse(texto);
    } catch {
      throw new ErrorClaude(`Claude no devolvió JSON válido [${etiqueta}]: ${texto.slice(0, 200)}`);
    }
  }
  return { mensaje, texto, datos };
};
