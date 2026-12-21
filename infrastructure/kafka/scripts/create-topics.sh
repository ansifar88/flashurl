#!/usr/bin/env bash
set -euo pipefail

CONTAINER="${KAFKA_CONTAINER:-flashurl-kafka}"
BOOTSTRAP="${KAFKA_BOOTSTRAP:-localhost:9092}"

create_topic() {
  local name="$1"
  local partitions="$2"
  local rf="$3"

  docker exec "$CONTAINER" /opt/kafka/bin/kafka-topics.sh \
    --bootstrap-server "$BOOTSTRAP" \
    --create \
    --if-not-exists \
    --topic "$name" \
    --partitions "$partitions" \
    --replication-factor "$rf" >/dev/null
}

create_topic "url.created" 6 1
create_topic "url.updated" 6 1
create_topic "url.deleted" 6 1
create_topic "url.restored" 6 1
create_topic "url.clicked" 12 1
create_topic "flashurl.dlq" 3 1

echo "Kafka topics verified:"
docker exec "$CONTAINER" /opt/kafka/bin/kafka-topics.sh \
  --bootstrap-server "$BOOTSTRAP" \
  --list | sort
