#!/usr/bin/env bash
# Recreate + smoke-check library-service / hostel-service on the school EC2 host.
# Run from /opt/school (or /home/ec2-user/opt/school) after pulling this branch.
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.school.ec2-rds.yml}"
ENV_FILE="${ENV_FILE:-.env.school.production}"
PROJECT="${COMPOSE_PROJECT_NAME:-school}"
GATEWAY="${GATEWAY_URL:-http://127.0.0.1:9090}"

dc() {
  docker compose -p "$PROJECT" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" --profile phase-b "$@"
}

echo "== Recreate library-service + hostel-service =="
dc up -d --force-recreate --no-deps library-service hostel-service

echo "== Wait for containers =="
for i in 1 2 3 4 5 6 7 8 9 10; do
  lib_state=$(docker inspect -f '{{.State.Status}}' "$(dc ps -q library-service)" 2>/dev/null || echo missing)
  hos_state=$(docker inspect -f '{{.State.Status}}' "$(dc ps -q hostel-service)" 2>/dev/null || echo missing)
  echo "  try $i: library=$lib_state hostel=$hos_state"
  if [[ "$lib_state" == "running" && "$hos_state" == "running" ]]; then
    break
  fi
  sleep 3
done

echo "== Gateway path smoke (expect 401 without token, not 503) =="
for path in /api/library/bootstrap /api/hostel/bootstrap /api/library/ops/bootstrap /api/hostel/ops/bootstrap; do
  code=$(curl -sS -o /dev/null -w "%{http_code}" "$GATEWAY$path" || true)
  echo "  $path -> $code"
  if [[ "$code" == "503" ]]; then
    echo "FAIL: $path still 503 — check docker logs library-service / hostel-service and Eureka registration"
    exit 1
  fi
done

echo "OK: library/hostel reachable via gateway (auth required)."
