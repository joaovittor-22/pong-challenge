#!/usr/bin/env bash
# Sobe um servidor local para o jogo e abre no navegador.
# Necessário com navegadores em Flatpak (como o Firefox do Nobara): abrindo o
# index.html direto, eles só recebem esse arquivo e não carregam o CSS nem os scripts.
#
#   ./jogar.sh          inicia (ou reaproveita) o servidor e abre o jogo
#   ./jogar.sh parar    desliga o servidor
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${PORT:-8000}"
URL="http://127.0.0.1:$PORT/"
PID_FILE="${XDG_RUNTIME_DIR:-/tmp}/pong-challenge-$PORT.pid"

server_running() {
    [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null
}

if [[ "${1:-}" == "parar" ]]; then
    if server_running; then
        kill "$(cat "$PID_FILE")" && rm -f "$PID_FILE"
        echo "Servidor parado."
    else
        echo "O servidor não estava rodando."
    fi
    exit 0
fi

if ! server_running; then
    # a porta já está ocupada por outro programa?
    if ss -ltn "sport = :$PORT" | grep -q LISTEN; then
        echo "A porta $PORT já está em uso. Rode com outra porta: PORT=8123 ./jogar.sh"
        exit 1
    fi
    # só aceita conexões desta máquina; continua rodando depois de fechar o terminal
    setsid python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$PROJECT_DIR" \
        >/dev/null 2>&1 < /dev/null &
    echo $! > "$PID_FILE"
    for _ in $(seq 1 20); do
        curl -fs "$URL" >/dev/null && break
        sleep 0.2
    done
fi

echo "Pong Challenge em $URL"
echo "Para desligar o servidor: ./jogar.sh parar"
xdg-open "$URL" >/dev/null 2>&1 &
