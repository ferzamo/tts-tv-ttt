# tts-tv-ttt

Generador automático de series de vídeos animados y narrados para TikTok: telenovelas, el horóscopo convertido en culebrón, paridas random… (los temas están en [`temas.md`](temas.md)).

Este README es la especificación de lo que hay que construir. Si eres una IA trabajando en este repo, léelo entero antes de empezar y síguelo.

## Objetivo

Varias veces al día (por defecto a las 8:00, 12:00 y 16:00 de España) y sin ningún ordenador encendido, GitHub Actions publica **un vídeo vertical de al menos 1 minuto** que es la siguiente parte de una historia por capítulos. Lo normal es que el vídeo ya esté hecho: se preparan por adelantado en local (ver "Vídeos preparados en local") y el workflow solo lo publica. Si no queda ninguno preparado, Actions lo produce entero, con los pasos de abajo. Hay **hasta 3 historias en curso a la vez** y los vídeos se van turnando entre ellas: dos vídeos seguidos nunca son de la misma historia.

1. Si hay menos de 3 historias en curso, empieza una nueva: la primera de la **cola de historias hechas en local** (ver "Cola de historias hechas en local") o, si la cola está vacía, una que Claude **inventa por su cuenta** con la API: tema, personajes y trama completa, repartida en **entre 2 y 6 partes**. Antes consulta el registro de historias ya contadas para no repetirse. En ese momento se crean también todos los assets (personajes y fondos) que la historia necesita.
2. Si no, se coge la siguiente parte pendiente de la historia en curso que lleva más tiempo sin publicar (sin repetir la del último vídeo).
3. ElevenLabs genera el audio: el narrador y, si hay voces configuradas, una voz distinta para cada personaje.
4. Remotion renderiza el vídeo usando solo código y SVG, con el audio encima y subtítulos sincronizados.
5. El vídeo se sube como artefacto de la ejecución, en la pestaña **Actions** del repo, para descargarlo y subirlo a TikTok a mano.
6. La parte se marca como publicada y el estado se guarda con un commit.

Con 3 vídeos al día y 3 historias en curso, cada historia saca una parte al día. Cuando una termina, deja su hueco y el siguiente vídeo empieza otra. Nadie tiene que elegir temas ni escribir nada: todo es automático.

### Fuera de alcance (no hacer)

- **Nada interactivo.** Sin preguntas al espectador, sin "comenta A o B", sin opciones al final. Claude decide la historia entera al crearla.
- Subir a TikTok automáticamente. De momento el vídeo se descarga a mano desde Actions.
- Bases de datos o servicios extra (Supabase, etc.). El estado vive en el propio repo.
- Que Claude escriba código de Remotion en cada ejecución. Claude solo produce datos: el JSON de la historia y SVG que cumplen un contrato fijo. La plantilla del vídeo es código fijo del repo, así una ejecución sin nadie mirando no puede romper el render.
- Generar assets en los vídeos diarios. Los assets se crean una sola vez, al crear la historia (ver "Assets").

## Stack

| Pieza | Uso |
|---|---|
| Node 22, ESM | Todos los scripts |
| Claude API (`@anthropic-ai/sdk`, modelo `claude-opus-5-5`) | Inventar la historia y dibujar los SVG que falten |
| ElevenLabs, `POST /v1/text-to-speech/{voice_id}/with-timestamps` | Voces y tiempos de cada carácter |
| Remotion 4 (React) | Render del vídeo: 1080×1920, 30 fps, H.264 |
| GitHub Actions | Ejecución diaria y almacenamiento del vídeo (artefacto) |
| GitHub Releases (borrador `pendientes`) | Vídeos preparados en local que esperan su franja |

## Configuración

En local todo está en `.env` (en `.gitignore`, **nunca** se sube). En GitHub va en Settings → Secrets and variables → Actions, o con `npm run github:sync` (ver más abajo). Esta tabla es la referencia de todas las variables:

| Variable | En GitHub | Qué es |
|---|---|---|
| `ANTHROPIC_API_KEY` | Secret | Clave de Claude: platform.claude.com → Settings → API keys |
| `ELEVENLABS_API_KEY` | Secret | Clave de ElevenLabs: elevenlabs.io → Developers → API keys |
| `ELEVENLABS_MODEL_ID` | Variable | `eleven_v4` (por defecto: el más expresivo, entiende etiquetas de interpretación como `[crying]`) o `eleven_multilingual_v2` (sin etiquetas; se quitan antes de enviar el texto) |
| `PARTES_MIN` / `PARTES_MAX` | Variable | Mínimo y máximo de partes por historia. Por defecto `2` y `6` |
| `HORAS_GENERACION` | Variable | Horas locales (0-23) a las que se genera un vídeo cada día, separadas por comas. Por defecto `8,12,16` |
| `ZONA_HORARIA` | Variable | Zona horaria de esas horas. Por defecto `Europe/Madrid` |
| `TELEGRAM_BOT_TOKEN` | Secret | Opcional. Token del bot que manda los vídeos por Telegram (lo da @BotFather) |
| `TELEGRAM_CHAT_ID` | Secret | Opcional. Chat al que llegan; lo rellena `npm run telegram:configurar` |
| `RESPALDO` | Variable | Qué hace el workflow en una franja sin vídeos preparados en local: `renderizar` (por defecto: lo genera Actions, como antes, y avisa por Telegram) o `avisar` (solo avisa; la franja se queda sin vídeo hasta que prepares más). Lanzado a mano, renderiza siempre |
| `MODELO_HISTORIA` | Variable | Opcional. Modelo de Claude (`opus`, `sonnet` o `haiku`; por defecto `opus`) que escribe el guion de las historias nuevas |
| `MODELO_DIBUJOS` | Variable | Opcional. Modelo que dibuja y revisa los personajes y fondos SVG de las historias nuevas |
| `MODELO_ALARGAR` | Variable | Opcional. Modelo que alarga una parte cuando se queda corta de palabras o de audio |
| `MODELO_DIRECCION` | Variable | Opcional. Modelo que hace la dirección de escena de cada parte (acciones, gestos, reacciones, planos). Antes de cambiarlo, compáralo con `scripts/comparar-direccion.mjs` (ver "Vídeos preparados en local") |
| `REMOTION_GL` | Solo en local | Opcional. OpenGL de Chrome al renderizar. En un Mac se usa `angle` (la GPU) sin ponerla; en Actions, lo de Remotion por defecto (swangle, por software) |

Los cuatro `MODELO_*` valen igual en local, donde los usa `claude -p` con la suscripción (`npm run preparar -- responder`, `npm run preparar -- historia` y `./preparar-todo.sh`), y en el respaldo de Actions con la API, una vez subidos con `npm run github:sync`. En la API son `claude-opus-5-5`, `claude-sonnet-5-5` y `claude-haiku-5-5` (`MODELOS_CLAUDE` en `scripts/lib/config.mjs`). Lo que hagas tú en una sesión de Claude Code sin esos comandos va con el modelo de la sesión.

Las voces no van en el `.env`: los narradores y las voces de personaje están en `voces.json` (ver "Voces").

Los scripts leen siempre de `process.env`. En local se lanzan con `node --env-file=.env`; en Actions no existe `.env` y las variables las pone el workflow.

## Temática y público

- **Temas**: cada historia nueva coge al azar uno de los temas de [`temas.md`](temas.md), sin repetir el de la historia anterior. Cada tema es un apartado `## Nombre` con texto libre para Claude (de qué van las historias, tono, personajes, lugares, recursos y hashtags) y una línea opcional `Opciones:`; se pueden añadir, cambiar o quitar a mano, y el propio archivo explica cómo. De partida hay tres:
  - **Telenovela**: amores, traiciones, secretos y venganzas, en cualquier país o sin decirlo.
  - **Horóscopo**: una telenovela protagonizada por los signos del zodiaco, cada uno actuando como su signo. Cada signo lleva una camiseta con su nombre escrito en el pecho (`shirtText`, lo escribe el programa).
  - **Paridas random**: historias absurdas y surrealistas, con giros imposibles y frases citables, para que quien hace scroll se pare en seco.
- **Los personajes son siempre personas**, sea cual sea el tema: nada de animales, objetos con cara ni criaturas (pueden aparecer en la narración, pero no en escena ni hablando). El schema de la historia no ofrece otra cosa, la validación rechaza cualquier personaje que no sea `kind: "human"` y la revisión de cada dibujo comprueba que sea una persona.
- La historia guarda su tema en `theme` (también en el registro); las de antes de los temas son telenovelas. Al alargar una parte se usa el mismo tema.
- **Público**: chicas jóvenes que ven TikTok durante el día. Cada vídeo tiene que engancharlas en los 2 primeros segundos y dejarlas con ganas de ver la siguiente parte.
- **Español neutro**, que se entienda igual en España que en Latinoamérica, sin modismos de un solo país.
- **Historias simples**, para ver en el metro con media atención, como los storytime dramáticos virales de TikTok: una premisa que se cuenta en una frase, un solo conflicto, pocos personajes (3 o 4), lugares genéricos sin país ni barrio, poca explicación y giros claros y exagerados. Es una regla del prompt (`promptSistema` en `scripts/historia.mjs`) y vale para todos los temas.
- **Límites**, para que TikTok no limite el alcance: los personajes humanos son adultos; nada de sexo explícito, violencia gráfica, autolesiones ni drogas; nada de personas, marcas o telenovelas reales. Besos, celos, bofetadas de telenovela y lágrimas sí.

## Registro de historias (para no repetir)

`historias/registro.json` guarda todas las historias contadas y su progreso. Se commitea en cada ejecución.

```json
{
  "stories": [
    {
      "id": "2026-12-01-la-boda-de-valeria",
      "theme": "telenovela",
      "title": "La boda de Valeria",
      "synopsis": "Valeria descubre el día de su boda que su prometido y su mejor amiga…",
      "tropes": ["mejor amiga traidora", "boda interrumpida", "hijo secreto"],
      "characters": ["Valeria", "Sebastián", "Camila", "Doña Elvira"],
      "setting": "Guadalajara, México; hacienda familiar",
      "parts": 4,
      "created": "2026-12-01",
      "status": "in-progress",
      "published": [
        { "part": 1, "date": "2026-12-01", "hora": 8, "at": "2026-12-01T07:21:40.512Z", "run": "https://github.com/ferzamo/tts-tv-ttt/actions/runs/...", "telegram": true }
      ]
    }
  ]
}
```

- Las historias en curso son las que tienen `status: "in-progress"` (como mucho 3, `HISTORIAS_SIMULTANEAS` en `scripts/lib/registro.mjs`). Al publicar su última parte pasan a `"finished"`.
- `telegram` dice si el vídeo llegó a Telegram: `telegram.mjs enviar` deja constancia en `salida/telegram.json` solo cuando lo manda, y `marcar-publicada.mjs` lo apunta (si el envío falla, no está configurado o el vídeo pasa de 50 MB, `false`). Lo usa `ESTADO.md`.
- Una historia se puede cancelar a mano poniendo `status: "cancelled"` (y, si se quiere, `cancelled: { date, reason }`): no se continúa, deja su hueco a una nueva y se olvida para siempre (no se le pasa a Claude para no repetir ni bloquea nombres). Sus partes ya publicadas siguen contando para las franjas.
- Las historias de la cola (ver abajo) no están en el registro hasta que empiezan: entonces se añaden como cualquier historia nueva, con `status: "in-progress"`.
- Cada publicación guarda en `at` el instante real en que se marcó. Con eso `planificar` (en `scripts/lib/registro.mjs`) decide qué toca en cada vídeo: primero una historia creada que aún no publicó nada (si falló el render al crearla, se reintenta en vez de empezar otra); si hay menos de 3 en curso, una nueva; si no, la que lleva más tiempo sin publicar, nunca la del último vídeo.
- Las historias que se intercalan procuran ser de temas distintos y con narradores distintos: el tema y el narrador de una historia nueva nunca repiten los de la anterior y, si se puede, tampoco los de las que siguen en curso.
- Al crear una historia, Claude recibe el registro entero (con el tema de cada historia) y tiene que inventar algo distinto, sobre todo de las del mismo tema: otra premisa, otra combinación de `tropes`, otro ambiente y nombres de protagonistas no usados en las últimas 20 historias (salvo en los temas con la opción `nombres repetibles`, como el horóscopo).
- El código lo comprueba después: si el título ya existe o se repiten nombres de protagonistas recientes, se le pide otra vez (máximo 2 reintentos).

## Cola de historias hechas en local

Inventar una historia con la API (guion y dibujos) cuesta unos 2,2-2,7 $; continuarla, céntimos. Para no pagarlo, las historias se pueden hacer en local con Claude Code, con el mismo prompt, el mismo schema y las mismas validaciones que la API, y dejarlas en una **cola**:

- Una historia en la cola vive en `historias/<id>/` (con su `historia.json` y sus personajes; los fondos nuevos ya en la biblioteca) con `queued` (el instante en que se encoló) y **sin entrada en `registro.json`**. Así, encolar en local nunca toca el registro que commitea el workflow y no hay conflictos al hacer push.
- Cuando el vídeo diario tiene que empezar una historia nueva, coge la de la cola con el `queued` más antiguo y la añade al registro (`scripts/lib/cola.mjs`). Solo si la cola está vacía la inventa Claude con la API.
- Al preparar otra historia para la cola, las que ya esperan turno cuentan como las más recientes del registro (`conCola`): no se repiten títulos ni nombres, el tema y el narrador no repiten los de la última encolada y sus fondos descansan.
- La dirección de escena (y alargar una parte que se quede corta) la hace Claude Code al preparar los vídeos en local (ver abajo). Solo si Actions tiene que renderizar por no quedar vídeos preparados la hace la API: son céntimos.

Pasos (`scripts/cola.mjs`, no llama a la API de Claude):

1. `node --env-file=.env scripts/cola.mjs encargo [--tema <id>]`: sortea el tema (o usa el pedido), el narrador, las voces candidatas y el plan de fondos, y deja en `salida/encargo/` el prompt (`prompt.md`), el schema y el contexto.
2. Escribir la respuesta en `salida/encargo/historia.json` y validarla con `node --env-file=.env scripts/cola.mjs historia`, que enseña las palabras de cada parte y deja en `dibujos.md` el contrato, el pedido y la lista de revisión de cada SVG.
3. Dibujar los SVG en `salida/encargo/personajes/` y `salida/encargo/fondos/`; `node --env-file=.env scripts/cola.mjs revisar [id…]` comprueba el contrato y renderiza los fotogramas de revisión en `salida/encargo/revision/`, que se miran con la misma lista que la revisión con visión de la API.
4. `node --env-file=.env scripts/cola.mjs guardar [--sin-gestos id,id]`: vuelve a validar, guarda la historia en la cola y los fondos en la biblioteca. `--sin-gestos` marca los personajes cuyos brazos no se mueven bien (salen con los brazos quietos). Un fondo nuevo sin dibujo se sustituye por el más parecido del catálogo.
5. Commit y push de `historias/` y `assets/` (con `git pull --rebase` antes).

`node --env-file=.env scripts/cola.mjs` sin más enseña las historias en curso y la cola.

## Vídeos preparados en local

El render en los runners de Actions va por software (swangle) y es lento; en un Mac, Remotion usa la GPU (`gl: "angle"`, ver `glRender` en `scripts/render.mjs`) y va mucho más rápido. Por eso los vídeos se preparan por adelantado en local y Actions solo los publica:

1. **En local**, `npm run preparar -- plan [N]` (`scripts/preparar.mjs`) decide los próximos N vídeos con las mismas reglas de turnos que el vídeo diario (`planificarVarios` en `scripts/lib/registro.mjs`), contando como publicados los que ya están preparados (`conPendientes`). Las historias nuevas salen de la cola; si hace falta una y la cola está vacía, el plan para ahí (en local no se inventan con la API; `./preparar-todo.sh` las escribe con Claude Code: ver "Todo de una vez" más abajo). Genera el audio de cada uno (ElevenLabs, lo mismo que antes; lo ya generado sale de `.cache/elevenlabs`).
2. Lo que hacía la API en cada vídeo (la dirección de escena y, si una parte se queda corta de palabras o de audio, alargarla) queda como **encargo** para Claude Code en `salida/preparar/<orden>-direccion/` o `<orden>-alargar/`: `prompt.md` (el mismo prompt que recibiría la API), `schema.json` y, cuando se responde, `respuesta.json`. Así no se gasta API: solo ElevenLabs. La skill `preparar-videos` lo explica paso a paso.
3. `npm run preparar -- seguir` aplica las respuestas con las mismas validaciones que la API (si una no pasa, los problemas quedan en `errores.md` del encargo) y, cuando no falta ninguno, renderiza los vídeos en orden y sube cada uno a GitHub en cuanto está (no queda copia en local: para verlo antes de que salga, descárgalo de la release `pendientes`).
4. Commit y push de `historias/`: la dirección y lo alargado quedan en `historia.json`.

**Todo de una vez, sin intervención.** `./preparar-todo.sh <días>` (en la raíz; es `node --env-file=.env scripts/preparar.mjs todo <días>` con `caffeinate` para que el Mac no se duerma) hace lo mismo sin que tengas que abrir Claude Code y **sin la API de Claude**: lo que harías en una sesión (responder los encargos y escribir historias) lo hace Claude Code sin interfaz, `claude -p` (`scripts/lib/claude-code.mjs`), con la suscripción con la que está iniciada la CLI. A `claude` nunca le llega `ANTHROPIC_API_KEY` (con ella cobraría por la API) y el script la borra de su entorno al empezar, así que no puede gastar API. Solo se paga ElevenLabs.
- Deja preparados los vídeos de esos días (`días × 3`), **contando los que ya hay** en la release: con 3 días y 4 ya subidos, prepara 5.
- Sigue las historias en curso y empieza las de la cola. Si la cola se acaba, Claude Code escribe y dibuja una historia nueva siguiendo la skill `historia-para-la-cola` (solo puede editar archivos y ejecutar `scripts/cola.mjs`), y el script la sube al momento, antes que ninguno de sus vídeos: el workflow necesita su `historia.json` para publicarlos.
- Cada encargo (alargar, dirigir) se responde con `claude -p` sin herramientas, con el mismo prompt (`system.md` y `peticion.md` del encargo) y el mismo schema que la API; si no pasa la validación, se le devuelven los problemas para que los corrija. Después se renderiza y se sube, vídeo a vídeo.
- Hace solo los commits y los push (exige estar en la rama principal). Si GitHub cambia a mitad (Actions publica un vídeo mientras tanto), vuelve a planificar con el estado nuevo (hasta 3 veces). Si se corta, volver a lanzarlo sigue desde lo que ya está subido.

**Dónde esperan.** Cada vídeo son dos assets de la release **borrador** `pendientes` (`scripts/lib/pendientes.mjs`): el mp4 y un JSON con la historia, la parte, la duración y la descripción para TikTok. Se llaman `<orden>.<id de la historia>.parte-<n>.mp4`/`.json` y se publican del orden más bajo al más alto. Al ser un borrador no son públicos aunque el repo lo sea, no crean etiqueta y no engordan el historial de git (meter los mp4 en el repo sí lo haría). El JSON se sube después del mp4: un mp4 sin su JSON es una subida a medias y no cuenta. La release se crea sola con la primera subida. En local la API de GitHub se usa con el token de la CLI (`gh auth login` una vez).

**Publicar.** En cada franja, el job `publicar` del workflow (`scripts/publicar.mjs`, sin `npm ci`) coge el más antiguo, lo descarga, lo sube como artefacto, lo manda por Telegram, lo marca como publicado, guarda el estado con un commit y, solo entonces, lo borra de la release. Tarda segundos. Si algo falla antes del commit, el vídeo sigue en la release y se reintenta; si falla el borrado, en el siguiente intento se ve que ya está publicado y se borra.

**Historias que empiezan en local.** Una historia de la cola cuya primera parte se prepara en local no entra en `registro.json` hasta que el workflow publica esa parte (`marcar-publicada.mjs` la añade entonces). Así en local nunca se toca el registro que commitea el workflow, y no hay conflictos al hacer push.

**Comprobaciones.** `plan` exige que tu `registro.json` sea el de GitHub (si no, `git pull --rebase`). Justo antes de subir cada vídeo se comprueba contra GitHub que esa parte no esté publicada ni preparada ya (p. ej. si Actions la renderizó mientras tanto) y que la anterior esté publicada o preparada.

**Si se acaban.** Cuando quede menos de un día de vídeos preparados, llega un aviso por Telegram en cada publicación. En una franja sin ninguno, con `RESPALDO=renderizar` (por defecto) el job `generar` lo produce en Actions como siempre (con la API para la dirección) y avisa por Telegram; con `RESPALDO=avisar` solo avisa. El aviso de una franja sin vídeos se manda una vez (queda apuntado en `registro.json`, `avisos.sinPreparados`).

```bash
npm run preparar                  # lo preparado en GitHub (y para cuántos días da), la cola y el plan a medias
npm run preparar -- plan 9        # los próximos 9 vídeos (3 días a 3 al día): audio y encargos
npm run preparar -- seguir        # aplica las respuestas a los encargos; con todas, renderiza y sube
npm run preparar -- responder     # responde los encargos con `claude -p` (MODELO_DIRECCION, MODELO_ALARGAR) y sigue como `seguir`
npm run preparar -- historia      # una historia nueva para la cola con `claude -p` (MODELO_HISTORIA, MODELO_DIBUJOS); admite --tema <id>
npm run preparar -- descartar     # olvida el plan a medias (lo ya subido se queda)
./preparar-todo.sh 3              # todo de una vez con Claude Code (sin API): 3 días de vídeos, historias nuevas si hacen falta
```

**Un modelo por tarea.** En una sesión de Claude Code, las skills no hacen el trabajo con el modelo de la sesión: `preparar-videos` lanza `npm run preparar -- responder`, que manda cada encargo a `claude -p` con el modelo de su tarea (`MODELO_DIRECCION` o `MODELO_ALARGAR`), y `historia-para-la-cola` lanza `npm run preparar -- historia`, que escribe el guion con `MODELO_HISTORIA` y, en otra ejecución, lo dibuja con `MODELO_DIBUJOS` (igual que `./preparar-todo.sh`). Así sus prompts tampoco llenan el contexto de la sesión. Para probar un modelo antes de cambiarlo, `node --env-file=.env scripts/comparar-direccion.mjs sonnet [orden]` le quita la dirección a un vídeo ya preparado de la release, se la pide a ese modelo con el mismo prompt y las mismas validaciones, la renderiza (el audio sale de `.cache/elevenlabs`) y deja en `comparar/` el vídeo de la release y el nuevo para verlos uno al lado del otro. No toca `historia.json` ni la release.

**Cambios de la plantilla en los ya preparados.** Un cambio en `src/` solo llega a los vídeos que se rendericen después. Para aplicarlo también a los que esperan en la release, `node --env-file=.env scripts/rerenderizar.mjs [orden...]` los vuelve a renderizar (todos, o solo esos números) y los sustituye sin cambiar su orden, su nombre ni su JSON. No gasta: la dirección está en `historia.json` y el audio sale de `.cache/elevenlabs` (sin la clave de ElevenLabs, así que un vídeo con alguna línea fuera de la caché se queda como estaba); si el audio no dura lo mismo que el vídeo subido, tampoco lo cambia. El nuevo se sube con un nombre provisional (`nuevo-…`, que el workflow no toma por un vídeo) y el cambio se hace fuera de las franjas en las que el workflow puede estar publicando. Unos 4 minutos por vídeo; no lo lances a la vez que `npm run preparar` (los dos usan `salida/`).

Para quitar un vídeo preparado antes de que salga, borra sus dos assets de la release (en GitHub, Releases → `pendientes` → editar) y descarta y rehaz el plan de los que van detrás si eran de la misma historia (se comprobaría que falta la parte anterior).

## Número de partes

Claude decide cuántas partes tiene cada historia, entre `PARTES_MIN` (2) y `PARTES_MAX` (6), según la cantidad de trama: no se rellena para llegar a más partes ni se aprieta para hacer menos. Cada parte dura al menos 1 minuto (ver "Duración").

## Formato de la historia

Cada historia vive en `historias/<id>/historia.json`, junto a sus personajes en `historias/<id>/personajes/`. Lo escribe Claude al crear la historia y no se modifica, salvo para alargar una parte todavía no publicada.

```json
{
  "id": "2026-12-01-la-boda-de-valeria",
  "theme": "telenovela",
  "title": "La boda de Valeria",
  "synopsis": "…",
  "tropes": ["mejor amiga traidora", "boda interrumpida"],
  "setting": "Guadalajara, México; hacienda familiar",
  "created": "2026-12-01",
  "narrator": { "voiceId": "<sorteado de voces.json al crear la historia>", "name": "Lizy", "gender": "female" },
  "characters": [
    {
      "id": "valeria",
      "name": "Valeria",
      "kind": "human",
      "description": "Protagonista, 27 años, ingenua y apasionada. Pelo largo castaño, vestido rojo.",
      "gender": "female",
      "colors": { "skin": "#f2c4a2", "hair": "#5a3220", "outfit": "#c8102e", "eyes": "#6b3e1f", "lips": "#c2303f" },
      "shirtText": null,
      "voiceSlot": "VOZ_1",
      "voiceId": "<se copia de la voz sorteada al crear la historia>",
      "voiceName": "Malena"
    },
    { "id": "camila", "name": "Camila", "description": "La mejor amiga traidora…", "gender": "female", "colors": { "…": "…" }, "voiceSlot": null, "voiceId": null }
  ],
  "backgrounds": ["salon-hacienda", "iglesia"],
  "newBackgrounds": [
    { "id": "salon-hacienda", "description": "Para el ilustrador, sin personas ni texto", "closestExisting": "salon-mansion" }
  ],
  "parts": [
    {
      "part": 1,
      "title": "El vestido equivocado",
      "hook": "Mi mejor amiga llevaba MI vestido de novia",
      "recap": "",
      "caption": "Descripción y hashtags para publicar esta parte en TikTok",
      "music": "the-drama",
      "scenes": [
        {
          "background": "iglesia",
          "transition": null,
          "camera": "zoom-in",
          "cameraTarget": null,
          "characters": [
            { "id": "valeria", "position": "left", "depth": "normal", "expression": "happy", "action": "idle" },
            { "id": "camila", "position": "right", "depth": "normal", "expression": "smug", "action": "enter-right" }
          ],
          "lines": [
            { "speaker": "narrator", "text": "El día de su boda, Valeria lo tenía todo: el vestido, la iglesia y al hombre de su vida.", "expression": null, "action": null, "prop": { "character": "valeria", "item": "bouquet" }, "reaction": null, "shot": { "type": "master", "character": null } },
            {
              "speaker": "valeria",
              "text": "¿Camila? ¿Qué haces vestida así?",
              "expression": "surprised",
              "action": { "character": "valeria", "action": "step-back", "target": "camila" },
              "prop": null,
              "reaction": { "character": "camila", "expression": "smug" },
              "shot": { "type": "close-up", "character": "valeria" }
            }
          ]
        }
      ]
    }
  ]
}
```

- `kind` es siempre `human` en las historias nuevas. `animal` solo existe en historias antiguas (p. ej. la gaviota de «La lavadora número siete»), que siguen su curso con sus personajes: el render les dibuja hocico y nariz de animal; `shirtText` es el texto que el render escribe en el pecho de su camiseta (el signo en el tema del horóscopo), o `null`. Sin estos campos (historias antiguas): persona sin texto.
- `gender` y `colors` los usa el render para los rasgos (pestañas, color de ojos y labios, cejas) y la silueta de respaldo.
- `recap` es la frase de resumen desde la parte 2 (`""` en la parte 1); se oye justo después del hook.
- `newBackgrounds` recuerda qué fondos creó esta historia; si alguno no pasó la validación lleva `replacedBy` con el fondo que lo sustituye.
- Los dos personajes dibujados a mano de `assets/referencia/` se le pasan a Claude como referencia de estilo al dibujar los personajes nuevos.

### Valores permitidos

- `background`: los ids del catálogo de fondos (`assets/fondos/catalogo.json`) más los fondos nuevos creados para esa historia.
- `characters[].id` y `speaker`: los personajes de la historia, o `narrator`.
- `position`: `left`, `center`, `right`.
- `depth`: `normal`; `front` (en primer plano, de espaldas y desenfocado a un lado del encuadre: plano por encima del hombro); `back` (al fondo, más pequeño y desenfocado).
- `transition` de cada escena: cómo se entra desde la anterior: `fade`, `cut`, `black` (fundido a negro, para los saltos de tiempo), `flash` (destello), `swipe` (barrido). Con `null` o sin el campo se elige sola (negro si el narrador empieza con «Esa noche…», «Años después…»; destello en las escenas con bofetada o `dramatic-zoom`; barrido al cambiar de lugar; fundido en lo demás).
- `expression`: `neutral`, `happy`, `sad`, `crying`, `angry`, `surprised`, `in-love`, `smug`.
- `action`: `idle`, `enter-left`, `enter-right`, `exit-left`, `exit-right`, `shake`, `turn-away`, `approach`, `hug`, `slap`.
- `lines[].action`: lo que hace un personaje de la escena cuando empieza a sonar esa línea (también en las del narrador), o `null`. `{ character, action, target }`, con `action` entre `nod`, `shake-head`, `laugh`, `sob`, `tremble`, `lean-in`, `step-back`, `walk-to`, `leave`, `turn-away`, `kneel`, `faint`, `push`, `slap`, `hug`, `kiss`, `enter` (entra caminando a mitad de escena), `appear` (aparición sorpresa: se abre una puerta de luz y se le ve a contraluz antes de iluminarse) y los gestos con los brazos, solo para los personajes con brazos articulados y sin un objeto en la mano: `point` (señala a target), `cover-face` (se tapa la cara), `hand-on-heart` (la mano al corazón), `hand-to-mouth` (la mano a la boca) y `hands-on-hips` (en jarras); y `target` el personaje al que va dirigida (`null`: el más cercano). Los gestos se mantienen mientras dura la línea; los que sostienen un objeto lo hacen con sus propias manos, y al hablar a veces acompañan la frase con la mano.
- `lines[].reaction`: plano de reacción, o `null`. `{ character, expression }`: al final de la línea la cámara corta a la cara de quien escucha, que cambia a esa expresión.
- `lines[].prop`: un objeto que un personaje saca en esa línea y sostiene hasta el final de la escena, o `null`. `{ character, item }`, con `item` entre `letter`, `document`, `photo`, `phone`, `ring`, `wine-glass`, `bouquet`, `baby` (dibujados por código en `src/Objetos.tsx`).
- `lines[].shot`: el plano en el que se ve la línea (el montaje), o `null`/ausente para que lo elija el montaje automático. `{ type, character }`, con `type` entre `master` (plano de conjunto: la cámara de la escena), `close-up` (primer plano de `character`) y `detail` (plano detalle del objeto que se saca en la línea, o del último que alguien tiene en la mano; `character`: quien lo tiene, o `null`).
- `camera`: `static`, `zoom-in`, `zoom-out`, `pan-left`, `pan-right`, `dramatic-zoom` (zoom rápido a la cara de un personaje para los momentos clave; lleva `cameraTarget` con el id del personaje).

Además de lo que dice el guion, los personajes actúan solos (`src/actuacion.ts`): cambian de postura según la expresión (encogidos si están tristes, echados hacia delante si están enfadados…), reaccionan cuando les cambia la expresión, gesticulan al hablar inclinándose hacia quien escucha, quien escucha asiente de vez en cuando y todos se balancean un poco en reposo. Los ojos miran hacia abajo cuando están tristes y de vez en cuando apartan la vista, las cejas suben en las palabras con énfasis (o se fruncen si están enfadados) y los párpados se entornan según con qué cara escuchan.

**Planos** (`src/planos.ts`): dentro de cada escena la cámara corta en seco entre el plano de conjunto, los primeros planos y los planos detalle, según el `shot` de cada línea. Si una línea no lo trae (partes dirigidas antes de que existiera, o si falla la dirección), el montaje automático pone en detalle el objeto que se saca y, en los diálogos de dos o más personajes, el primer plano de quien habla (plano y contraplano), salvo en la primera línea de la escena, que la sitúa. Todo lo que mueve a alguien por la escena o junta a dos personajes (`walk-to`, `leave`, `enter`, `appear`, `faint`, `kneel`, `push`, `slap`, `hug`, `kiss`, `step-back`) se ve siempre en conjunto, igual que lo que rodea a una bofetada y la salida de quien se va al final; un primer plano que no se pueda ver (de espaldas, fuera de cuadro, todavía sin entrar) también se queda en conjunto. Cada primer plano se encuadra al empezar y se queda quieto, acercándose muy despacio: el personaje se mueve dentro del plano y la cámara solo le acompaña si se sale de una zona alrededor de su sitio. La cara sale siempre al mismo tamaño y a la misma altura (bajo los subtítulos), y si a alguien se le sigue viendo en primer plano (su plano de reacción y luego su línea) se mantiene el encuadre. El plano detalle enseña el objeto grande en sus manos, con la escena desenfocada detrás.

**Profundidad** (`src/Escena.tsx`): el fondo va en una capa aparte que acompaña a la cámara solo en parte (`PARALAJE` en `src/animacion.ts`), así que en los acercamientos y primeros planos parece más lejos; a partir de cierto zoom se desenfoca, y en los primeros planos también se desenfocan los demás personajes. Cuesta algo de render: unos 100 s por cada 30 s de vídeo en un Mac Intel con 4 procesos, frente a 78 s sin desenfoques.

**De espaldas** (`turn-away`, o en primer plano por encima del hombro con `depth: "front"`): no hay un dibujo de espaldas, así que se saca del de frente (`src/svg.ts`, `deEspaldas`). Se queda la silueta del cuerpo y de los brazos: lo que es del tono de la piel (nuca, hombros, orejas, brazos al aire) se mantiene y la ropa pasa a un solo color (el del vestuario si el dibujo lo usa; si no, el que más ocupa), con sus sombras algo más oscuras. Desaparecen los detalles de delante: piezas pequeñas (botones, colgantes, broches), motivos repetidos (`<use>`, como los estampados), collares y líneas. Encima va el pelo de detrás, que cae por la espalda, y la cabeza cubierta de pelo; el flequillo y los mechones de delante no se ven.

Efectos de tensión (`src/Escena.tsx`): la cámara se acerca despacio mientras alguien dice una línea dramática (enfadado, llorando, sorprendido o gritando); la viñeta se tiñe de rojo con los enfados, empujones y bofetadas; las bofetadas tienen un impacto a cámara lenta con líneas de impacto y golpe de cámara; y los gritos (una exclamación corta que ocupa toda la línea, o la etiqueta `[shouting]`) salen con líneas de impacto y subtítulos grandes en mayúsculas.

La puesta en escena (`action`, `prop`, `reaction` y `shot` de cada línea; `transition` y `depth` de cada escena) no la escribe Claude al inventar la historia, sino en una llamada aparte por parte (`scripts/direccion.mjs`), después de generar el audio y antes del render: así el schema de la historia no crece (la API rechaza las gramáticas demasiado grandes) y el de la dirección puede ser plano. Claude completa lo que falta sin tocar el texto ni lo que ya estaba decidido, y se guarda en `historia.json`. Si falla, el vídeo sale igual, solo con la actuación automática.

El JSON Schema que se le pasa a Claude se genera **a partir de los catálogos que existen en el código y de las voces configuradas**, con estos valores como `enum`. Así Claude nunca puede pedir algo que el render no sepa dibujar.

### Reglas del guion

- La primera frase de cada parte (`hook`) aparece en grande en pantalla y es lo primero que se oye. Tiene que enganchar en 2 segundos.
- Desde la parte 2, una frase corta de resumen al principio para quien llega nuevo.
- Todas las partes menos la última acaban en suspense. La última cierra la historia.
- Mezcla de narración y diálogo: el narrador cuenta y los personajes con voz dicen frases cortas y dramáticas.
- Sin preguntas al espectador ni llamadas a comentar.
- Entre 6 y 10 escenas por parte.

## Voces

- `voces.json` tiene dos listas: `narrators` y `voices`, cada voz con `name`, `gender` (`F`/`M`), `accent`, `profile` y `voice_id` (ElevenLabs → Voices → la voz → Copy voice ID; valen voces de la Voice Library aunque no estén en "My Voices"). Los campos que falten se completan, si se puede, con `GET /v1/voices/{voice_id}`.
- Al crear cada historia se sortea:
  - el **narrador**, al azar entre `narrators` y distinto del de la historia anterior;
  - **10 voces candidatas** (5 de mujer y 5 de hombre) al azar entre `voices`. Claude hace el reparto: asigna cada voz a como mucho un personaje de su mismo género, por edad y carácter; los acentos se pueden mezclar (de España y de Latinoamérica en la misma historia).
- El narrador (`narrator`) y el `voiceId` de cada personaje se copian en `historia.json`: el narrador y cada personaje suenan igual en todas las partes aunque cambie `voces.json` a mitad de historia.
- Claude sabe el género del narrador sorteado: si el hook o la narración van en primera persona, concuerdan con él.
- Los personajes sin voz no hablan en directo: sus frases las cuenta el narrador en estilo indirecto.

## Audio (ElevenLabs)

En el prototipo anterior se probó con una sola voz. Con varias voces:

- Una llamada al endpoint `with-timestamps` por cada línea (`output_format=mp3_44100_128`), con la voz de quien habla. Pasar `previous_text` y `next_text` con las líneas vecinas para que la entonación sea continua.
- **Etiquetas de interpretación** (`scripts/lib/etiquetas.mjs`): con `eleven_v4` el texto puede llevar indicaciones en inglés entre corchetes que la voz interpreta sin leerlas (`[crying]`, `[whispers]`, `[shouts]`, `[sighs]`, `[gasps]`, `[mischievously]`…). Claude las escribe en los momentos fuertes (como mucho 2 por línea; se validan). Las líneas de personaje sin etiqueta reciben una según su `expression` (`crying` → `[crying]`, `angry` → `[angry]`, `smug` → `[mischievously]`…). Las etiquetas aparecen en la alineación con duración casi cero: se quitan de los subtítulos, del hook en pantalla y del recuento de palabras.
- Usar `alignment` (sigue el texto original) y no `normalized_alignment` (reescribe números y abreviaturas). Agrupar caracteres en palabras separadas por espacios: `{ text, start, end }`.
- Montar la línea de tiempo: las líneas una detrás de otra, con unos 0,3 s de pausa entre líneas y unos 0,6 s entre escenas. Las palabras pasan a tener tiempos globales. Tras la última palabra, unos 2 s de margen para el cierre.
- Salida: un mp3 por línea en `salida/audio/` y `salida/tiempos.json` (fps, duración total en frames, inicio y frames de cada escena, y para cada línea su archivo, su inicio, quién habla y sus palabras con tiempos). Remotion coloca cada mp3 en su sitio con `<Sequence>` y `<Audio>`.

## Duración: mínimo 1 minuto por vídeo

- Cada vídeo debe durar **60 s o más** (requisito obligatorio), idealmente entre 65 y 90 s.
- Medido con `eleven_v4` y etiquetas: unas 2,11 palabras por segundo hablando; con las pausas, N palabras ≈ N/2,11 + 9 s (con `eleven_multilingual_v2` eran 2,43). Por tanto cada parte necesita **entre 140 y 175 palabras** (≈ 75-92 s) contando hook, resumen, narración y diálogos, sin contar las etiquetas (`PALABRAS_MIN`/`PALABRAS_MAX` en `scripts/lib/guion.mjs`).
- Antes de llamar a ElevenLabs, contar las palabras. Si una parte no llega, pedir a Claude que la alargue.
- Después de generar el audio, comprobar su duración real. Si baja de 60 s, pedir a Claude que alargue esa parte sin cambiar lo que pasa y volver a generar el audio (máximo 2 intentos). Si aun así no llega, la ejecución falla. Nunca se publica un vídeo de menos de 60 s.

## Assets: crear una vez, reutilizar siempre

Los vídeos diarios **nunca** generan assets: solo usan los que ya existen. Todo se crea al crear la historia.

- **Fondos**: biblioteca global en `assets/fondos/`, con un `catalogo.json` (id y descripción de cada fondo). Se reutilizan entre historias, con rotación (ver abajo). La biblioteca inicial se dibuja a mano durante el desarrollo, con unos 10 escenarios de telenovela: salón de mansión, dormitorio, cocina, oficina, hospital, iglesia, restaurante, jardín de noche, calle con lluvia, playa al atardecer. Los fondos nuevos de cada historia se generan, se validan y se añaden a la biblioteca global para las siguientes.
- **Rotación de fondos, para no repetirse** (`scripts/lib/rotacion.mjs`):
  - Un fondo usado en una historia **descansa durante las 4 historias siguientes**: no se le ofrece a Claude. El registro guarda los `backgrounds` de cada historia.
  - Cada historia usa entre 3 y 5 lugares y **crea fondos nuevos**: al menos 1, y más cuantos menos queden disponibles (con menos de 3 disponibles el mínimo sube; como mucho 4). Los nuevos tienen que ser lugares distintos de todos los del catálogo, también de los que descansan.
  - Nada se borra: los fondos ocupan pocos KB y vuelven a estar disponibles cuando acaba su descanso. La biblioteca crece unos 1-3 fondos por historia.
- **Personajes**: cada historia tiene su reparto, en `historias/<id>/personajes/<id>.svg`. Se dibujan todos una vez al crear la historia y se reutilizan en todas sus partes.
- **Expresiones y boca por código**: los ojos, las cejas, la boca, las lágrimas y el rubor los dibuja Remotion encima de la cara. Así un solo SVG por personaje sirve para todas las expresiones, y la boca se mueve sincronizada con sus palabras.

### Contrato de los SVG generados

- **Personajes**: de cintura para arriba, `viewBox="0 0 600 800"`. La cara es un óvalo de piel **sin rasgos**: `<ellipse cx="300" cy="260" rx="90" ry="110">` dentro de `cuerpo`. Cinco grupos hijos directos de `<svg>` en este orden (antes solo puede haber `<defs>`): `id="pelo-detras"`, `id="cuerpo"` (cuello, torso con la ropa y la cabeza sin rasgos, sin brazos), `id="brazo-izq"`, `id="brazo-der"` e `id="pelo-delante"`. Remotion dibuja los rasgos entre `cuerpo` y los brazos. El pelo no puede tapar ojos ni boca: `pelo-delante` no entra en el rectángulo x 222-378, y 196-372.
- **Brazos articulados**: cada brazo cuelga junto al cuerpo; `brazo-izq` (el de la izquierda del dibujo) va del hombro (160, 490) al codo (140, 650) y lleva dentro `antebrazo-izq`, del codo a la muñeca (138, 790) con la mano abierta colgando; `brazo-der` es su simétrico (hombro 440, 490; codo 460, 650; muñeca 462, 790). Remotion (`src/brazos.ts`) lleva el codo y la muñeca a donde diga cada gesto; cada tramo gira y se acorta a lo largo si viene hacia la cámara (escorzo), así que el torso tiene que estar entero debajo. Los personajes de antes no tienen brazos aparte (no gesticulan), y vale un SVG sin ellos. Si el dibujo está bien pero los brazos no se mueven bien, se acepta con los brazos quietos: `historia.json` guarda en `characters[].arms` quién puede gesticular.
- **Fondos**: `viewBox="0 0 1440 1920"`, más ancho que el encuadre para que los paneos no enseñen bordes. Sin personas ni texto.
- **Estilo común**: ilustración plana, colores cálidos y dramáticos, sin degradados complicados. Todos los assets deben parecer de la misma serie.
- **Prohibido**: `<script>`, `<image>`, `<foreignObject>`, `<style>` (varios SVG conviven en la misma página y el CSS se mezclaría: solo atributos de presentación), `<text>`, enlaces externos y atributos `on*`. Máximo unos 30 KB por SVG. Los `id` internos se prefijan al incrustarlos, así que dos SVG pueden usar el mismo nombre de degradado.
- **Validación** de cada SVG antes de guardarlo:
  1. Parsearlo y comprobar el contrato (grupos, viewBox, elementos prohibidos).
  2. Renderizar un fotograma de prueba con `renderStill`.
  3. Enseñarle esa imagen a Claude (visión) para que confirme que se ve bien, que la cara está en su sitio y que encaja con la descripción. Con los brazos aparte, también una segunda imagen con el personaje en cuatro poses (`RevisionBrazos`), con su veredicto propio.
- Si un SVG no pasa la validación tras 2 intentos: para fondos, se usa el más parecido de la biblioteca; para personajes, el último dibujo que estaba bien salvo los brazos (sin gestos) o, si no hay, una silueta genérica dibujada por código con los colores de su descripción (con brazos articulados).

## Vídeo (Remotion)

- Composición vertical de 1080×1920 a 30 fps. La duración sale de `tiempos.json`.
- Solo código y SVG (componentes React). Nada de imágenes ni vídeos externos. Además de las voces suenan la música de fondo y los efectos de sonido (ver "Música de fondo" y "Efectos de sonido").
- **Primeros 2 s**: el `hook` en letras grandes y "Parte X de N", enteros desde el fotograma 0 (sin animación de entrada): TikTok usa ese fotograma como portada.
- Cada escena pinta su fondo, los personajes en su posición, con su expresión y acción, y el movimiento de cámara. Fundido corto entre escenas.
- Quien habla mueve la boca al ritmo de sus palabras y puede cambiar de expresión en su línea.
- `dramatic-zoom`: zoom rápido a la cara del personaje, el clásico momento de telenovela.
- **Subtítulos** palabra a palabra, sincronizados con `tiempos.json` y resaltando la palabra que suena. En los diálogos se ve el nombre de quien habla, con un color por personaje.
- **Final**: "Continuará…" en todas las partes menos la última, que muestra "Fin".
- **Volumen**: al terminar el render, `render.mjs` iguala todo el audio del vídeo a −14 LUFS (el habitual en redes; las voces de ElevenLabs salen a unos −20) con `loudnorm` en dos pasadas, sin tocar la mezcla de voces y música ni volver a codificar la imagen. Usa el ffmpeg que trae Remotion (`scripts/lib/ffmpeg.mjs`).
- **Zonas seguras de TikTok**: nada importante (subtítulos, rótulos) en el 20 % inferior ni pegado al lado derecho, donde TikTok pone sus botones y la descripción.
- `npm run studio` permite previsualizar con el último audio y tiempos generados.

## Música de fondo

- Biblioteca fija en `assets/musica/`: 36 pistas descargadas una sola vez, sin coste por vídeo. Todas son **CC0 (dominio público)** de [FreePD](https://freepd.com), que cerró en 2025; se descargaron de su copia en [archive.org](https://archive.org/details/freepd) y se cotejaron con otra copia independiente. Por ser CC0 se pueden usar en vídeos monetizados, sin dar crédito, y pueden estar en un repo público. `catalogo.json` guarda de cada pista su ambiente (`romance`, `tristeza`, `emocion`, `tension`, `misterio`, `amenaza`, `esperanza`, `alegria`, `elegancia`, `latina`), una descripción para Claude y el título y autor originales.
- Al crear la historia, Claude elige una pista para cada parte (`music`, solo puede ser un id del catálogo) según su ambiente, sin repetir la misma en partes seguidas. Las historias de antes de la música reciben una fija por historia y parte.
- Todas las pistas están recortadas a 110 s (con fundido de salida) e igualadas a −20 LUFS con `scripts/musica.mjs`. En el vídeo suenan a 0,2 de volumen (unos 14 dB por debajo de las voces), entran con un fundido, suben en el "Continuará…" y se apagan al final. La música suena siempre desde el primer segundo. Las 10 pistas más cortas tienen final propio (`ending` en el catálogo: el segundo en que empieza su final), que tiene que caer donde acaba la última frase para que su cola suene bajo el "Continuará…": si sobra pista se salta su principio, y si falta, a mitad de vídeo entra otra copia adelantada de la misma pista con un fundido cruzado de 3 s bajo las voces. Las demás empiezan con el vídeo y, si este dura más que la pista, se repiten.
- Para cambiar pistas: borra el mp3 y su entrada del catálogo, o prepara una nueva con `node scripts/musica.mjs <archivo.mp3> <id>` y añádela al catálogo (el script dice su `ending` si lo tiene). Comprueba la licencia antes: tiene que permitir redistribuir el archivo, porque el repo es público (Pixabay, por ejemplo, no lo permite). `npm test` comprueba que el catálogo y los mp3 coinciden.

## Efectos de sonido

- Biblioteca fija en `assets/efectos/`: un mp3 por efecto y `catalogo.json` con su id, para qué es, el prompt (en inglés) con el que se generó, su duración y el `volumen` al que suena en el vídeo. Se generan una sola vez con Sound Effects de ElevenLabs (`node --env-file=.env scripts/efectos.mjs`, que crea los que falten; con ids, los vuelve a generar), sin coste por vídeo. La clave de ElevenLabs necesita el permiso `sound_generation`. Con un plan de pago de ElevenLabs los efectos se pueden usar en vídeos monetizados y estar en el repo público.
- Al generarlos, a cada efecto se le quita el silencio del principio (para que el golpe caiga justo en su momento) y se iguala su nivel (máximo −14 dB RMS en ventanas de 50 ms, pico de −1 dBFS).
- La plantilla (`src/Sonidos.tsx`) los coloca con los mismos cálculos que la imagen: `impacto` en el gancho y en los planos de reacción fuertes (sorpresa, enfado, llanto, tristeza), `revelacion` en el dramatic-zoom, `bofetada`, `empujon`, `caida` (desmayo), `aparicion` (appear), `barrido` y `destello` en las transiciones swipe y flash, el sonido del objeto que se saca (`movil`, `papel` para cartas, documentos y fotos, `anillo`, `copa`) y `continuara` bajo el «Continuará…». Para no saturar, dos efectos nunca suenan a menos de 0,6 s, los golpes dramáticos se dejan 3 s entre sí, el mismo objeto no suena dos veces en 6 s y, si chocan, se queda el más importante. Suelen salir unos 10 por vídeo.
- Un efecto sin mp3 no suena; para cambiar uno, se edita su prompt y se vuelve a generar, o se ajusta su `volumen`. `npm test` comprueba el catálogo.

## Ejecución diaria

### Horas configurables

El cron de GitHub no puede leer variables y va en UTC, así que:

- El workflow se dispara **cada 5 minutos** (cron `4-59/5 * * * *`, lejos de las horas en punto). GitHub trata el cron como "si puede" y se salta muchas ejecuciones (con una por hora llegaron a pasar franjas enteras sin ninguna), así que se le da muchas oportunidades: con `HORAS_GENERACION=8,12,16` los vídeos salen en cuanto GitHub despierta el workflow a partir de las 8:00, 12:00 y 16:00 de España. Las horas se cambian en la variable.
- Un primer job ligero (`scripts/toca-hoy.mjs`, con un checkout que solo baja `historias/registro.json`) decide si toca generar. Cada hora de `HORAS_GENERACION` es una **franja**, que dura esa hora y las 3 siguientes (menos si pisaría la siguiente franja). Toca si la hora local en `ZONA_HORARIA` cae en una franja que todavía no tiene vídeo. La franja viaja al job de render (`FRANJA`) y `marcar-publicada.mjs` la apunta en `published` (`date` y `hora`). Las partes publicadas antes de haber franjas no tienen `hora` y cuentan como la primera franja de su día. Si no toca, el workflow termina ahí.
- Lanzado a mano (`workflow_dispatch`), genera siempre, sin mirar la hora. Si se lanza dentro de una franja, cuenta como el vídeo de esa franja; fuera de ellas, no ocupa ninguna (`hora: null`).
- **Lo que de verdad lanza los vídeos a su hora** es un cronjob de [cron-job.org](https://cron-job.org) (`tts-tv-ttt`, `5 8,12,16 * * *` en la zona Europe/Madrid del propio job) que hace `POST https://api.github.com/repos/ferzamo/tts-tv-ttt/actions/workflows/diario.yml/dispatches` con el cuerpo `{"ref":"main","inputs":{"modo":"programado"}}` y las cabeceras `Authorization: Bearer <token>`, `Accept: application/vnd.github+json` y `Content-Type: application/json`. Si va bien, GitHub responde `204`. El token es un *fine-grained token* limitado a este repo con el permiso **Actions: Read and write** (Metadata se añade sola). Cuando caduque, el cronjob empezará a dar `401`: hay que generar otro y pegarlo en la cabecera.
- El cron de GitHub queda solo de respaldo. Es "si puede": entre el 28 y el 30 de noviembre de 2026 disparó como mucho 6 de unas 200 ejecuciones programadas, a horas sueltas, y no generó ningún vídeo. `workflow_dispatch`, en cambio, arranca al instante.
- Con el input `modo: programado`, un lanzamiento manual se comporta como el cron: solo genera si toca por la hora, así que el programador externo nunca duplica vídeos. Por eso se puede lanzar varias veces en la misma franja como red de seguridad (p. ej. `5,35 8,12,16 * * *`); las llamadas que lleguen con la franja ya hecha no hacen nada.
- Las comprobaciones programadas que no hacen nada se borran solas del historial de Actions (`scripts/limpiar-ejecuciones.mjs`): solo las del cron, terminadas hace más de una hora, que no fallaron y que no dejaron ningún vídeo (sin artefactos). No vale mirar la duración: publicar un vídeo preparado también tarda menos de un minuto.

Así las horas se cambian desde las variables de GitHub sin tocar código, el horario de verano se respeta solo, un retraso de GitHub no hace perder un vídeo y, si una ejecución falla, se reintenta sola en las 3 horas siguientes. Generar los vídeos del día por separado no gasta más: Claude solo se paga al crear una historia y ElevenLabs por carácter, se generen juntos o no.

Coste: el repo es público, así que los minutos de Actions no cuentan. Si fuera privado, GitHub cobra como mínimo 1 minuto por ejecución y las comprobaciones cada 5 minutos pasarían de los 2.000 minutos gratis al mes: habría que espaciar el cron y usar un programador externo.

### `scripts/diario.mjs`

1. Decide de qué historia es el vídeo (ver "Registro"): sigue una de las que están en curso o, si hay menos de 3, empieza la primera de la cola (ver "Cola de historias hechas en local") o, si está vacía, crea una: llama a Claude, valida el JSON, comprueba que no repite (ver "Registro"), genera y valida los assets que falten, y lo guarda todo en `historias/<id>/` con su entrada en `registro.json`.
2. Elige la siguiente parte pendiente.
3. Genera el audio y los tiempos, comprobando la duración mínima.
4. Renderiza `salida/video.mp4`.
5. Escribe `salida/descripcion.txt` con el `caption` de la parte.
6. Escribe en `$GITHUB_OUTPUT` el nombre del artefacto: `tiktok-<id>-parte-<n>-de-<N>`.

`diario.mjs` **no** marca la parte como publicada. Lo hace un paso posterior del workflow (`scripts/marcar-publicada.mjs`) solo después de subir el artefacto. Así, ejecutarlo en local para probar no avanza la historia.

### Workflow `.github/workflows/diario.yml`

- Disparadores: `schedule` cada 5 minutos y `workflow_dispatch` (con el input `modo`).
- `concurrency` para que nunca haya dos ejecuciones a la vez. Si una comprobación espera a que termine un render, al arrancar verá que esa franja ya tiene vídeo y no hará nada.
- `permissions: contents: write`, para hacer commit del estado y leer y borrar los vídeos de la release `pendientes` con el `GITHUB_TOKEN`, y `actions: write`, para borrar las comprobaciones vacías.
- `timeout-minutes: 30` en el job de render.
- Jobs: `comprobar` (¿toca?), `publicar` (el vídeo preparado en local más antiguo, ver "Vídeos preparados en local"; después de marcarlo, `resumen.mjs` actualiza `ESTADO.md`) y `generar`, que solo se ejecuta si no quedaba ninguno preparado y `RESPALDO=renderizar` (o se lanzó a mano).
- Pasos de `generar`: checkout → setup-node 22 con caché de npm → `npm ci` → `node scripts/diario.mjs` → `actions/upload-artifact` (vídeo y descripción, `retention-days: 90`) → `node scripts/marcar-publicada.mjs` → `node scripts/resumen.mjs` (`ESTADO.md`) → commit y push de `historias/`, `assets/` y `ESTADO.md`.
- Si se crea una historia nueva (con sus assets) pero el render falla, se commitea igualmente (paso con `if: always()`), para no pagar otra vez a Claude en el reintento. La parte no se marca, así que se reintenta.
- Los commits los firma `github-actions[bot]`. Además de guardar el estado, mantienen el repo activo: GitHub desactiva los cron tras 60 días sin actividad.
- Remotion necesita Chrome Headless Shell. Comprobar que se descarga bien en el runner (`npx remotion browser ensure`) y cachearlo si tarda.

### Subir la configuración a GitHub

`npm run github:sync` lee el `.env` y lo sube al repo con la CLI de GitHub (`gh`): las claves como secrets (`gh secret set`) y el resto como variables (`gh variable set`). Las variables vacías se saltan. Requiere la CLI de GitHub (`gh`) y `gh auth login` una vez (en Mac Intel, Homebrew ya no la instala: vale el binario oficial de github.com/cli/cli/releases). También se puede hacer a mano en Settings → Secrets and variables → Actions.

## Claude API

- Antes de escribir el código, consultar la documentación actual de la API de Claude (o el skill `claude-api` de Claude Code). La API cambia y lo que recuerdes puede estar desfasado.
- SDK oficial `@anthropic-ai/sdk`, modelo `claude-opus-5-5`.
- Se llama a Claude al crear una historia (solo si la cola está vacía): una llamada para la historia, una por cada SVG que haya que dibujar y las revisiones con visión. En cada vídeo que renderiza Actions (solo cuando no quedan vídeos preparados en local), una llamada para la dirección de escena y, si una parte se queda corta, otra para alargarla. Los vídeos preparados en local no llaman a la API: eso lo hace Claude Code, en una sesión o sin interfaz con `./preparar-todo.sh` (ver "Vídeos preparados en local").
- Salida estructurada (`output_config.format` con el JSON Schema generado desde los catálogos), para que el JSON siempre sea válido.
- Son respuestas largas: usar streaming y `finalMessage()`.
- Comprobar `stop_reason` (`refusal`, `max_tokens`) antes de usar la respuesta. Activar el fallback del servidor para rechazos (ver documentación).

## Publicación (manual, de momento)

Cada vídeo llega por **Telegram** (`scripts/telegram.mjs`, paso del workflow después de subir el artefacto, tanto si se preparó en local como si lo renderizó Actions): un bot lo manda a tu chat con el título, la parte y la descripción para TikTok en monoespaciada, que en el móvil se copia con un toque. El chat hace de cola: los vídeos llegan en orden y se suben del más antiguo al más nuevo.

1. Guardar el vídeo del chat en el móvil (o descargar el artefacto desde la pestaña Actions).
2. Subirlo a TikTok con la descripción del mensaje (es la de `descripcion.txt`).
3. Activar la etiqueta de contenido generado por IA de TikTok, porque las voces y la historia están generadas con IA.

**`ESTADO.md`**, en la raíz, es una tabla con cada parte de cada historia y su estado: publicada (y si llegó a Telegram), vídeo hecho esperando en la release `pendientes`, solo guion o cancelada. Primero las historias empezadas y al final la cola, en el orden en que empezará. Lo escribe `scripts/resumen.mjs` y lo reescribe el workflow cada vez que publica un vídeo (en los dos jobs, justo después de marcar la parte), en el mismo commit que el estado; si falla, el vídeo sale igual y el resumen se queda como estaba. Como `registro.json`, solo lo commitea el workflow: no se edita a mano, para que un push desde local nunca choque con él. `node scripts/resumen.mjs` lo regenera en local para verlo.

Configurarlo, una vez: crear un bot con @BotFather, poner su token en `TELEGRAM_BOT_TOKEN` (`.env`), escribirle un mensaje al bot, `npm run telegram:configurar` (guarda `TELEGRAM_CHAT_ID` y manda un mensaje de prueba) y `npm run github:sync`. Sin esas dos claves el paso no hace nada. Si el envío falla, el vídeo sigue en Actions y la historia avanza igual; si pasa de 50 MB (el límite de los bots), llega un aviso con el enlace a la ejecución.

## Estructura del repo

```
.github/workflows/diario.yml
CLAUDE.md               mapa corto del repo para las sesiones de Claude Code (lo carga en cada sesión)
preparar-todo.sh        prepara en local N días de vídeos de principio a fin con Claude Code sin interfaz (historias nuevas incluidas), sin API
ESTADO.md               cada parte de cada historia y su estado: lo reescribe el workflow en cada publicación
scripts/
  toca-hoy.mjs          decide si toca generar (hora y si ya hay vídeo hoy)
  diario.mjs            orquesta un día completo (el respaldo cuando no hay vídeos preparados)
  preparar.mjs          prepara en local los próximos vídeos (audio, encargos para Claude Code, render) y los sube a la release
  comparar-direccion.mjs  prueba otro modelo en la dirección de escena contra un vídeo ya preparado (deja los dos en comparar/)
  publicar.mjs          en el workflow: publica el vídeo preparado más antiguo y lo borra de la release
  historia.mjs          Claude → historias/<id>/historia.json (+ no repetir, + alargar partes)
  cola.mjs              historias hechas en local para la cola, sin la API (encargo, historia, revisar, guardar)
  assets.mjs            Claude → SVG nuevos, con validación y respaldo
  voz.mjs               ElevenLabs → salida/audio/*.mp3 + salida/tiempos.json
  render.mjs            Remotion → salida/video.mp4 (y fotogramas de revisión)
  marcar-publicada.mjs  actualiza registro.json
  resumen.mjs           escribe ESTADO.md (cada parte de cada historia y su estado); lo ejecuta el workflow
  github-sync.mjs       sube el .env a secrets y variables de GitHub
  telegram.mjs          manda cada vídeo por Telegram (y `configurar`, para guardar el chat)
  preparar-studio.mjs   prepara salida/props.json para `npm run studio`
  musica.mjs            prepara una pista de música para assets/musica/ (recorte y volumen)
  efectos.mjs           genera los efectos de sonido de assets/efectos/ con ElevenLabs
  lib/                  config, guion, línea de tiempo, catálogos y schemas, validación, SVG, Claude, ElevenLabs
  test/                 pruebas (npm test)
src/                    proyecto Remotion: Root, Telenovela, Escena, Personaje, Rasgos, Subtitulos, Rotulos, animacion
src/catalogos.json      posiciones, expresiones, acciones y cámaras que sabe dibujar la plantilla
assets/fondos/          biblioteca global de fondos SVG + catalogo.json (se commitea)
assets/musica/          música de fondo CC0 (mp3) + catalogo.json (se commitea)
assets/efectos/         efectos de sonido (mp3) + catalogo.json (se commitea)
assets/referencia/      2 personajes dibujados a mano: referencia de estilo para los SVG que dibuja Claude
historias/
  registro.json         todas las historias y su progreso (se commitea)
  <id>/historia.json
  <id>/personajes/*.svg
salida/                 audio, tiempos, vídeo y revisiones de cada ejecución (en .gitignore)
salida/encargo/         la historia que se está preparando en local para la cola
salida/preparar/        el plan y los encargos de los vídeos que se están preparando en local
.cache/elevenlabs/      audios ya generados, para no pagarlos dos veces al probar en local (en .gitignore)
```

## Uso

```bash
npm ci
npm test                                          # pruebas rápidas, sin gastar nada
npm run studio                                    # previsualiza el último audio generado (o la historia a la que le toca, sin audio)
npm run render                                    # renderiza lo que se ve en Studio (salida/props.json)
npm run diario                                    # un día completo en local (no avanza la historia; gasta ElevenLabs)
npm run github:sync                               # sube el .env a GitHub (requiere gh)
npm run telegram:configurar                       # guarda el chat de Telegram al que llegan los vídeos
node --env-file=.env scripts/cola.mjs             # historias en curso y en la cola (ver "Cola de historias hechas en local")
npm run preparar -- plan 9                        # prepara en local los próximos 9 vídeos (ver "Vídeos preparados en local")
./preparar-todo.sh 3                              # lo mismo, de principio a fin y sin intervención (Claude Code sin interfaz, sin API): 3 días de vídeos
node scripts/resumen.mjs                          # regenera ESTADO.md (no lo commitees: lo hace el workflow)
```

En la composición `Galeria` de Studio se ven las 8 expresiones de un personaje. Remotion es gratis para personas y empresas pequeñas (hasta 3 empleados); a partir de ahí necesita licencia de empresa.

## Orden de implementación

1. Plantilla Remotion y `render.mjs` con una historia de ejemplo escrita a mano, 2 personajes y 2 fondos dibujados a mano. Afinar el estilo, las expresiones y la boca con `npm run studio`.
2. `voz.mjs`: varias voces, línea de tiempo y comprobación de los 60 s.
3. Biblioteca inicial de fondos.
4. `historia.mjs`: Claude, schema generado desde los catálogos, reparto de voces y registro.
5. `assets.mjs`: personajes y fondos nuevos con validación y fallback.
6. `diario.mjs`, `marcar-publicada.mjs` y `toca-hoy.mjs`.
7. Workflow y `github:sync`. Probar con `workflow_dispatch` hasta completar una historia entera.

## Está terminado cuando

- `npm run diario` en local genera `salida/video.mp4` de 1080×1920, de 60 s o más, con narrador, voces de personajes y subtítulos sincronizados.
- Lanzar el workflow a mano deja el vídeo como artefacto en la pestaña Actions y el registro avanza una parte.
- Las comprobaciones horarias solo generan vídeo en las franjas configuradas y como mucho uno por franja.
- Una historia dura entre 2 y 6 partes. Al terminar, la siguiente ejecución crea una nueva distinta de todas las del registro.
- Ninguna parte de una historia vuelve a generar personajes o fondos: solo los usa.
- Una ejecución fallida no avanza la historia.
- Ni `.env` ni ningún `.mp4` acaban en git.
