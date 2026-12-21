#!/usr/bin/env bash
set -euo pipefail

PASS=0
FAIL=0

check() {
  local label="$1"
  shift
  if "$@" >/dev/null 2>&1; then
    echo "[PASS] $label"
    PASS=$((PASS + 1))
  else
    echo "[FAIL] $label"
    FAIL=$((FAIL + 1))
  fi
}

echo "=== 1. Tooling ==="
check "k6 installed" command -v k6
check "toxiproxy-cli installed" command -v toxiproxy-cli
check "toxiproxy-server installed" command -v toxiproxy-server
check "docker installed" command -v docker

echo ""
echo "=== 2. Core Infrastructure Containers ==="
check "flashurl-mysql running" docker inspect -f '{{.State.Running}}' flashurl-mysql
check "flashurl-redis running" docker inspect -f '{{.State.Running}}' flashurl-redis
check "flashurl-kafka running" docker inspect -f '{{.State.Running}}' flashurl-kafka

TOPICS=$(docker exec flashurl-kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --list 2>/dev/null || true)
for topic in url.created url.updated url.deleted url.restored url.clicked flashurl.dlq; do
  if echo "$TOPICS" | grep -qx "$topic"; then
    echo "[PASS] Kafka topic: $topic"
    PASS=$((PASS + 1))
  else
    echo "[FAIL] Kafka topic missing: $topic"
    FAIL=$((FAIL + 1))
  fi
done

echo ""
echo "=== 3. Service /health, /ready, /metrics ==="
for entry in \
  "api-gateway:4000" \
  "url-service:4001" \
  "redirect-service:4002" \
  "user-service:4003" \
  "analytics-service:4004"; do
  name="${entry%%:*}"
  port="${entry##*:}"
  check "$name /health ($port)" curl -fsS "http://127.0.0.1:$port/health"
  check "$name /ready ($port)" curl -fsS "http://127.0.0.1:$port/ready"
  check "$name /metrics ($port)" curl -fsS "http://127.0.0.1:$port/metrics"
done

echo ""
echo "=== 4. Optional Monitoring Stack ==="
if curl -fsS "http://127.0.0.1:9090/-/healthy" >/dev/null 2>&1; then
  echo "[PASS] Prometheus healthy (9090)"
else
  echo "[INFO] Prometheus not started (run: docker compose -f docker-compose.monitoring.yml up -d)"
fi
if curl -fsS "http://127.0.0.1:3001/api/health" >/dev/null 2>&1; then
  echo "[PASS] Grafana healthy (3001)"
else
  echo "[INFO] Grafana not started (run: docker compose -f docker-compose.monitoring.yml up -d)"
fi

echo ""
echo "Summary: $PASS passed, $FAIL failed"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
