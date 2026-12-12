# tts-tv-ttt

Telenovelas animadas por partes para TikTok: guion y dibujos SVG (Claude), voces (ElevenLabs), vídeo
(Remotion). La documentación completa está en `README.md` (61 KB): **no la leas entera**. Busca la
sección con `grep -n "^#" README.md` y lee solo esa.

## Cómo funciona
- **GitHub Actions** (`.github/workflows/diario.yml`) solo publica: en cada franja (8, 12 y 16 h,
  Europe/Madrid) saca el vídeo más antiguo de la release borrador `pendientes`, lo manda por
  Telegram, lo marca en `historias/registro.json` y reescribe `ESTADO.md`. Si no queda ninguno, con
  `RESPALDO=renderizar` lo genera con la API (job `generar`, `scripts/diario.mjs`).
- **En local** se preparan los vídeos, sin la API de Claude (con la suscripción): skills
  `preparar-videos` y `historia-para-la-cola`, o `./preparar-todo.sh <días>` sin intervención.
- Lo dispara un cronjob de cron-job.org (`workflow_dispatch` con `modo: programado`); el cron del yml
  es solo de respaldo.

## Comandos
- `npm test`: las pruebas (`scripts/test/*.test.mjs`, node:test). Pásalas antes de cada commit.
- `npm run preparar`: estado; `-- plan N`, `-- responder` (encargos con `claude -p`), `-- seguir`,
  `-- descartar`, `-- historia [--tema id]` (historia nueva con `claude -p`). Detalle en la cabecera
  de `scripts/preparar.mjs`.
- `node --env-file=.env scripts/cola.mjs [encargo|historia|revisar|guardar]`: historias para la cola.
- `node --env-file=.env scripts/rerenderizar.mjs [orden...]`: vuelve a renderizar con la plantilla actual los
  vídeos que ya esperan en la release `pendientes` (audio de la caché, sin gastar) y los sustituye.
- `node --env-file=.env scripts/comparar-direccion.mjs [modelo] [orden]`: prueba otro modelo en la
  dirección de escena contra un vídeo ya preparado.
- `gh` está en `~/.local/bin` (añádelo al PATH). No hay brew ni ffmpeg.

## Reglas
- Antes de cada push, `git pull --rebase`: el bot de Actions commitea `historias/` y `ESTADO.md`.
- `historias/registro.json` y `ESTADO.md` solo los escribe el workflow. No los edites a mano.
- `salida/` es la carpeta pública de Remotion (se empaqueta en cada render): no dejes ahí archivos grandes.
- Cada tarea de Claude tiene su modelo en `.env` (`MODELO_HISTORIA`, `MODELO_DIBUJOS`, `MODELO_ALARGAR`,
  `MODELO_DIRECCION`; `modeloClaude` en `scripts/lib/config.mjs`). Las skills delegan en `claude -p`
  para que se respeten: no hagas tú esas tareas salvo que el usuario quiera participar.
- En local, nada llama a la API de Claude. `claude -p` siempre sin `ANTHROPIC_API_KEY` (`scripts/lib/claude-code.mjs`).
- `assets/` (60 MB de SVG y mp3) e `historias/` no son código: acota las búsquedas a `scripts/` y `src/`.

## Mapa
- `scripts/`: `preparar.mjs` (vídeos en local), `publicar.mjs` (Actions), `toca-hoy.mjs` (franjas),
  `historia.mjs` y `cola.mjs` (guiones), `direccion.mjs` (dirección de escena), `assets.mjs` (SVG),
  `voz.mjs` (ElevenLabs), `render.mjs` (Remotion), `marcar-publicada.mjs`, `resumen.mjs` (ESTADO.md),
  `telegram.mjs`. En `lib/`: config, registro, catálogos y schemas, validación (`validar.mjs`) y GitHub.
- `src/`: la plantilla de Remotion (`Escena.tsx`, `Personaje.tsx`, `Rasgos.tsx`, `animacion.ts`,
  `actuacion.ts`). `src/catalogos.json` tiene las acciones, expresiones y planos permitidos.
- `historias/<id>/historia.json` (+ `personajes/*.svg`), `assets/fondos/` (fondos SVG compartidos).
