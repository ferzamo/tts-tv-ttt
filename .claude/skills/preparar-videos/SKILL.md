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
4. Para cada encargo, lee **entero** su `prompt.md` (es exactamente lo que recibiría la API) y escribe
   `respuesta.json` en la misma carpeta cumpliendo `schema.json`:
   - `direccion`: una entrada por escena y, dentro, una por línea, en el mismo orden; `"none"`/`""` para
     nada. Dale vida (acciones, gestos con los brazos solo a quien los tiene, 2-4 reacciones, planos
     variados) siguiendo las reglas del prompt.
   - `alargar`: la parte completa, con lo que pide el prompt (palabras mínimas, mismos hechos).
5. `npm run preparar -- seguir`. Si una respuesta no pasa la validación, los problemas quedan en
   `errores.md` de su carpeta: corrige `respuesta.json` y repite. Un alargado puede generar después un
   encargo de dirección para esa misma parte. Cuando no falta ninguno, renderiza y sube los vídeos en
   orden: tarda varios minutos por vídeo, así que lánzalo en segundo plano y espera a que acabe.
6. Commit de `historias/` ("Vídeos preparados en local: …"), `git pull --rebase` y push a main
   (autorizado en este repo): la dirección y lo alargado quedan en `historia.json`.

Si piden hacerlo todo de una vez o sin intervención (también escribir historias si la cola se acaba),
es `./preparar-todo.sh <días>`: lo mismo, con Claude Code sin interfaz (`claude -p`, de la suscripción,
sin API) respondiendo los encargos y escribiendo las historias, y con los commits y los push. Tarda
varios minutos por vídeo: lo lanza el usuario (`! ./preparar-todo.sh 3`) o va en segundo plano.

Los vídeos subidos quedan copiados en `preparados/` por si se quieren ver antes de que salgan.
Si algo se tuerce a medias, `npm run preparar -- seguir` retoma donde se quedó (lo subido no se repite);
`npm run preparar -- descartar` olvida el plan.
