---
name: preparar-videos
description: Preparar en local, sin la API de Claude, los próximos vídeos de tts-tv-ttt (audio, dirección de escena, render con la GPU) y subirlos a la release "pendientes" de GitHub para que el workflow solo los publique en su franja. Úsalo cuando pidan preparar, renderizar o adelantar vídeos, "los vídeos de los próximos días" o "que no quedan vídeos preparados".
---

# Preparar vídeos en local

Lo que la API hacía en cada vídeo (la dirección de escena y, si una parte se queda corta, alargarla)
lo haces tú (Claude Code) respondiendo encargos: mismo prompt, mismo schema y mismas validaciones.
Solo se paga ElevenLabs. El proceso completo está en el README, "Vídeos preparados en local". Resumen:

1. `git pull --rebase` (el bot de Actions commitea el registro en cada publicación; `plan` lo exige).
2. `npm run preparar` enseña cuántos hay ya preparados en GitHub (y para cuántos días dan) y cuántas
   historias quedan en la cola. Si piden "N días", son N × 3 vídeos (3 franjas al día).
3. `npm run preparar -- plan N`. Genera el audio y deja los encargos en `salida/preparar/<orden>-<tipo>/`.
   Si avisa de que la cola de historias se acaba, ofrece encolar más con la skill `historia-para-la-cola`.
4. **No respondas tú los encargos**: lanza en segundo plano `npm run preparar -- responder` y espera a
   que acabe. Los responde `claude -p`, cada uno con el modelo de su tarea (`MODELO_DIRECCION` y
   `MODELO_ALARGAR` en `.env`; `opus` si no están), con el mismo prompt, schema y validaciones, y así
   sus prompts no llenan esta sesión. Cuando están todos, renderiza y sube los vídeos en orden (varios
   minutos por vídeo).
5. Solo si `responder` se rinde con un encargo (lo dice y deja `errores.md` en su carpeta): lee
   **entero** su `prompt.md`, escribe tú `respuesta.json` cumpliendo `schema.json` (`direccion`: una
   entrada por escena y, dentro, una por línea, en el mismo orden, `"none"`/`""` para nada; `alargar`:
   la parte completa con las palabras mínimas) y lanza `npm run preparar -- seguir`.
6. Commit de `historias/` ("Vídeos preparados en local: …"), `git pull --rebase` y push a main
   (autorizado en este repo): la dirección y lo alargado quedan en `historia.json`.

Si piden hacerlo todo de una vez o sin intervención (también escribir historias si la cola se acaba),
es `./preparar-todo.sh <días>`: lo mismo, con Claude Code sin interfaz (`claude -p`, de la suscripción,
sin API) respondiendo los encargos y escribiendo las historias, y con los commits y los push. Tarda
varios minutos por vídeo: lo lanza el usuario (`! ./preparar-todo.sh 3`) o va en segundo plano.

Los vídeos solo se guardan en la release `pendientes` (no queda copia en local).
Si algo se tuerce a medias, `npm run preparar -- seguir` retoma donde se quedó (lo subido no se repite);
`npm run preparar -- descartar` olvida el plan.
