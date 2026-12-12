#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

compose=(
  docker compose --project-name routeforce-demo --env-file data/demo/.env
  -f docker-compose.yml -f docker-compose.demo.yml
)
demo_socket="/tmp/routeforce-demo-$(id -u).sock"
tailscale=(tailscale --socket="$demo_socket")

case "${1:-}" in
  setup)
    umask 077
    mkdir -p data/demo
    if [[ ! -f data/demo/.env ]]; then
      postgres_password=$(openssl rand -hex 24)
      rabbitmq_password=$(openssl rand -hex 24)
      {
        printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)"
        printf 'POSTGRES_PASSWORD=%s\n' "$postgres_password"
        printf 'DATABASE_URL=postgres://postgres:%s@postgres:5432/routeforce?sslmode=disable\n' "$postgres_password"
        printf 'RABBITMQ_DEFAULT_USER=routeforce\nRABBITMQ_DEFAULT_PASS=%s\n' "$rabbitmq_password"
        printf 'RABBITMQ_URL=amqp://routeforce:%s@rabbitmq:5672/\n' "$rabbitmq_password"
        printf 'CORS_ALLOWED_ORIGINS=http://127.0.0.1:13000,http://127.0.0.1:13001\n'
      } > data/demo/.env
    fi
    if [[ ! -f data/demo/login.txt ]]; then
      openssl rand -hex 16 > data/demo/login.txt
    fi
    if [[ ! -f data/demo/login.sql ]]; then
      password_hash=$(htpasswd -niBC 10 demo < data/demo/login.txt)
      printf "UPDATE staff SET password_hash = '%s';\n" "${password_hash#demo:}" > data/demo/login.sql
    fi

    # Block internal inventory routes and the payment webhook at the demo ingress.
    sed '/location \/inventory-api\/ {/,/^    }/c\
    location /inventory-api/ { return 404; }
' admin-dashboard/nginx.conf > data/demo/admin.nginx.conf
    cp field-client/nginx.conf data/demo/field.nginx.conf
    for config in data/demo/{admin,field}.nginx.conf; do
      sed '/    location \/api\/ {/i\
    location = /api/v1/webhooks/payment { return 404; }\
    location ^~ /api/v1/webhooks/payment/ { return 404; }
' "$config" > "$config.tmp"
      mv "$config.tmp" "$config"
    done
    "${compose[@]}" up -d --build --wait --wait-timeout 180
    ;;
  start)
    "${compose[@]}" up -d --no-build --wait --wait-timeout 120
    ;;
  stop)
    "${compose[@]}" stop
    ;;
  status)
    "${compose[@]}" ps
    ;;
  login)
    umask 077
    daemon=$(command -v tailscaled)
    mkdir -p data/demo/tailscale
    if ! launchctl list com.routeforce.demo.tailscaled >/dev/null 2>&1; then
      launchctl submit -l com.routeforce.demo.tailscaled \
        -o "$PWD/data/demo/tailscaled.log" -e "$PWD/data/demo/tailscaled.log" -- \
        "$daemon" --tun=userspace-networking --socket="$demo_socket" \
        --statedir="$PWD/data/demo/tailscale" --port=0
    fi
    for attempt in {1..20}; do
      [[ -S "$demo_socket" ]] && break
      sleep 0.25
    done
    chmod 600 "$demo_socket"
    "${tailscale[@]}" up --hostname=routeforce-demo --accept-dns=false
    ;;
  publish)
    curl -fsS --max-time 5 http://127.0.0.1:13000/api/healthz >/dev/null
    curl -fsS --max-time 5 http://127.0.0.1:13001/api/healthz >/dev/null
    "${tailscale[@]}" funnel --bg --https=443 13000
    "${tailscale[@]}" funnel --bg --https=8443 13001
    ;;
  unpublish)
    "${tailscale[@]}" funnel --https=443 off
    "${tailscale[@]}" funnel --https=8443 off
    ;;
  *)
    printf 'Usage: bash scripts/demo.sh {setup|start|stop|status|login|publish|unpublish}\n' >&2
    exit 2
    ;;
esac
