---
name: historia-para-la-cola
description: Crear en local, sin la API de Claude, una historia nueva con sus dibujos (personajes y fondos SVG) y dejarla en la cola de tts-tv-ttt para que el vídeo diario la empiece. Úsalo cuando pidan generar, escribir o preparar historias para la cola, o "historias sin empezar".
---

# Historia para la cola

La historia y los dibujos los hace Claude Code en lugar de la API: mismo prompt, mismo schema y
mismas validaciones. El proceso completo está en el README, "Cola de historias hechas en local".

**Por defecto, no la hagas tú**: lanza en segundo plano `npm run preparar -- historia` (con
`--tema <id>` si piden un tema; ids en `temas.md`) y espera a que acabe. Escribe el guion con
`claude -p` y el modelo de `MODELO_HISTORIA`, lo dibuja en otra ejecución con el de `MODELO_DIBUJOS`
(en `.env`; `opus` si no están), lo deja en la cola y hace el commit y el push. Para varias, lánzalo
una vez por historia, una detrás de otra.

Hazla tú, con los pasos de abajo, solo si el usuario quiere participar (darle ideas, revisar el guion
antes de dibujarlo…) o si el comando falla. Entonces va con el modelo de esta sesión:

1. `git pull --rebase` (el bot de Actions commitea a diario).
2. `node --env-file=.env scripts/cola.mjs encargo [--tema <id>]`. Lee **entero** `salida/encargo/prompt.md`:
   es exactamente lo que recibiría la API (tema, voces candidatas, fondos disponibles y los que descansan,
   historias ya contadas). Si el usuario pidió un tema, pásalo con `--tema` (ids en `temas.md`).
3. Escribe `salida/encargo/historia.json` cumpliendo `salida/encargo/schema.json`. Apunta a la parte alta
   del rango de palabras de cada parte: si el audio no llega a 60 s, habrá que alargarla al preparar
   el vídeo (un encargo más de `preparar-videos`) o, si la renderiza Actions, con la API.
4. `node --env-file=.env scripts/cola.mjs historia`. Corrige hasta que valide; enseña las palabras por parte.
5. Dibuja cada SVG de `salida/encargo/dibujos.md` en su ruta, mirando antes los ejemplos que cita.
   `node --env-file=.env scripts/cola.mjs revisar [id…]` y **mira cada PNG** de `salida/encargo/revision/`
   con el Read, comprobando su lista de revisión (también la imagen `-brazos`). Repite hasta que se vean bien.
6. `node --env-file=.env scripts/cola.mjs guardar [--sin-gestos id,id]` (`--sin-gestos` para los
   personajes que estén bien pero cuyos brazos no se muevan bien).
7. Commit de `historias/` y `assets/`, `git pull --rebase` y push a main (autorizado en este repo).

Para varias historias, una detrás de otra: cada encargo tiene en cuenta las que ya están en la cola.
`node --env-file=.env scripts/cola.mjs` enseña lo que hay en curso y en la cola.
