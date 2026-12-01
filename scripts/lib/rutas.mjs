import path from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export const DIR_HISTORIAS = path.join(RAIZ, "historias");
export const REGISTRO = path.join(DIR_HISTORIAS, "registro.json");
export const dirHistoria = (id) => path.join(DIR_HISTORIAS, id);

export const DIR_FONDOS = path.join(RAIZ, "assets", "fondos");
export const CATALOGO_FONDOS = path.join(DIR_FONDOS, "catalogo.json");
export const CATALOGOS = path.join(RAIZ, "src", "catalogos.json");

/** Música de fondo (CC0) ya preparada con scripts/musica.mjs, y su catálogo. */
export const DIR_MUSICA = path.join(RAIZ, "assets", "musica");
export const CATALOGO_MUSICA = path.join(DIR_MUSICA, "catalogo.json");

/** Efectos de sonido (generados una vez con scripts/efectos.mjs) y su catálogo. */
export const DIR_EFECTOS = path.join(RAIZ, "assets", "efectos");
export const CATALOGO_EFECTOS = path.join(DIR_EFECTOS, "catalogo.json");

/** Personajes dibujados a mano que se le pasan a Claude como referencia de estilo. */
export const DIR_REFERENCIA = path.join(RAIZ, "assets", "referencia");
/** Narradores y voces de personaje entre los que se sortea en cada historia. */
export const VOCES = path.join(RAIZ, "voces.json");

export const DIR_SALIDA = path.join(RAIZ, "salida");
export const DIR_AUDIO = path.join(DIR_SALIDA, "audio");
/** Aquí se copia la pista de música del vídeo que se va a renderizar. */
export const DIR_MUSICA_SALIDA = path.join(DIR_SALIDA, "musica");
/** Aquí se copian los efectos de sonido para el render. */
export const DIR_EFECTOS_SALIDA = path.join(DIR_SALIDA, "efectos");
export const TIEMPOS = path.join(DIR_SALIDA, "tiempos.json");
/** Datos completos del último vídeo preparado (los lee `npm run studio`). */
export const PROPS = path.join(DIR_SALIDA, "props.json");
/** Qué historia y parte corresponden a salida/tiempos.json. */
export const ULTIMO = path.join(DIR_SALIDA, "ultimo.json");
/** Lo que diario.mjs deja para marcar-publicada.mjs. */
export const ESTADO = path.join(DIR_SALIDA, "estado.json");
export const VIDEO = path.join(DIR_SALIDA, "video.mp4");
export const DESCRIPCION = path.join(DIR_SALIDA, "descripcion.txt");
export const DIR_REVISION = path.join(DIR_SALIDA, "revision");
/** Historia que se está preparando en local para la cola (scripts/cola.mjs). */
export const DIR_ENCARGO = path.join(DIR_SALIDA, "encargo");
/** Plan y encargos de los vídeos que se están preparando en local (scripts/preparar.mjs). */
export const DIR_PREPARAR = path.join(DIR_SALIDA, "preparar");
/**
 * Copia de los vídeos preparados en local, para verlos antes de que se publiquen. Fuera de
 * salida/ para que Remotion no los meta en cada paquete (salida/ es su carpeta pública).
 */
export const DIR_PREPARADOS = path.join(RAIZ, "preparados");
/** Lo que publicar.mjs sacar deja para publicar.mjs borrar (los assets del vídeo publicado). */
export const PUBLICAR = path.join(DIR_SALIDA, "publicar.json");
/** Si telegram.mjs enviar mandó el vídeo de esta ejecución; marcar-publicada.mjs lo apunta en el registro. */
export const ENVIO_TELEGRAM = path.join(DIR_SALIDA, "telegram.json");
/** Resumen de los vídeos en la raíz del repo: lo reescribe el workflow al publicar (scripts/resumen.mjs). */
export const RESUMEN = path.join(RAIZ, "ESTADO.md");

/** Caché local de audios de ElevenLabs para no pagar dos veces la misma línea al probar. */
export const DIR_CACHE_AUDIO = path.join(RAIZ, ".cache", "elevenlabs");

export const ENTRADA_REMOTION = path.join(RAIZ, "src", "index.ts");

/** true si el módulo se está ejecutando directamente con `node <fichero>`. */
export const esPrincipal = (meta) =>
  !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(meta.url);

/** Temas de las historias, editables a mano (ver scripts/lib/temas.mjs). */
export const TEMAS = path.join(RAIZ, "temas.md");
