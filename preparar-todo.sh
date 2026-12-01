#!/bin/sh
# Prepara de principio a fin, sin intervención, los vídeos de los próximos N días (3 al día) y los
# deja en la release "pendientes" de GitHub: el workflow los manda por Telegram cada uno en su franja.
#
# - Sigue las historias en curso y empieza las de la cola. Si la cola se acaba, Claude inventa
#   historias nuevas con la API (guion y dibujos: unos 2,5 $ cada una), las encola y las sube.
# - Alarga y dirige cada parte con la API (céntimos), genera el audio con ElevenLabs, renderiza
#   con la GPU del Mac y sube cada vídeo en cuanto está.
# - Cuenta los que ya hay preparados: con 3 días y 4 ya en GitHub, prepara 5. Si se corta,
#   volver a lanzarlo sigue desde ahí. Hace solo los commits y los push (rama principal).
#
# Uso: ./preparar-todo.sh 3        Ver "Vídeos preparados en local" en el README.
set -e
cd "$(dirname "$0")"

if [ -z "$1" ]; then
  echo "Uso: ./preparar-todo.sh <días>   (p. ej. 3: deja preparados los vídeos de 3 días, 3 al día)"
  exit 1
fi

# Que el Mac no se duerma a mitad de un render.
if command -v caffeinate >/dev/null 2>&1; then
  exec caffeinate -i node --env-file=.env scripts/preparar.mjs todo "$1"
fi
exec node --env-file=.env scripts/preparar.mjs todo "$1"
