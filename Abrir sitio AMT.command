#!/bin/bash
# Doble clic desde el Finder: levanta el sitio de AMT en este computador y lo abre en el navegador.
# Mientras esta ventana siga abierta, el sitio responde en http://localhost.
# Para detenerlo, cierra la ventana o presiona Control + C.
cd "$(dirname "$0")" || exit 1

if ! command -v python3 >/dev/null 2>&1; then
  echo "No encontré python3; abro el sitio directamente desde el archivo."
  open "index.html"
  exit 0
fi

PORT=8000
while lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do PORT=$((PORT + 1)); done

echo "Sitio AMT en http://localhost:$PORT"
echo "Deja esta ventana abierta mientras lo revisas."
( sleep 1; open "http://localhost:$PORT" ) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
