#!/usr/bin/env bash
set -euo pipefail

echo "=== Redirect Service Counters (4002) ==="
curl -fsS http://127.0.0.1:4002/metrics | grep -E "^flashurl_(redirect_cache_lookups_total|kafka_events_published_total)" || true

echo "=== URL Service Outbox Counters (4001) ==="
curl -fsS http://127.0.0.1:4001/metrics | grep -E "^flashurl_kafka_events_published_total" || true

echo "=== Outbox Pending/Failed Rows in MySQL ==="
docker exec -e MYSQL_PWD="${URL_DB_PASSWORD:-flashurl_local_url_password}" flashurl-mysql \
  mysql -uflashurl_url -D flashurl_urls -N -e \
  "SELECT status, COUNT(*) FROM outbox_events GROUP BY status;" 2>/dev/null || true

echo "=== Kafka Consumer Lag ==="
docker exec flashurl-kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server localhost:9092 --describe --all-groups 2>/dev/null \
  | awk 'NR==1 || /url\.(clicked|created|updated|deleted)/ {print $1, $2, $3, $4, $5, $6}' || true
