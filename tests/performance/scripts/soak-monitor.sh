#!/usr/bin/env bash
set -euo pipefail

OUT_CSV="${1:-tests/performance/reports/phase5-soak-samples.csv}"
INTERVAL_SEC="${2:-60}"
SAMPLES="${3:-16}"

echo "minute,timestamp,gateway_rss_mib,url_rss_mib,redirect_rss_mib,user_rss_mib,analytics_rss_mib,gateway_p95_ms,redis_mem_mib,mysql_threads,outbox_pending,kafka_click_lag" > "$OUT_CSV"

prom_query() {
  local expr="$1"
  curl -fsS --get --data-urlencode "query=$expr" "http://127.0.0.1:9090/api/v1/query" 2>/dev/null || echo "{}"
}

for i in $(seq 0 $((SAMPLES - 1))); do
  ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

  rss_json=$(prom_query 'flashurl_nodejs_process_resident_memory_bytes')
  read -r gw_rss url_rss red_rss usr_rss ana_rss <<< "$(node -e "
    const d = JSON.parse(process.argv[1]);
    const map = {};
    for (const r of (d.data?.result || [])) map[r.metric.service] = (Number(r.value[1]) / 1048576).toFixed(1);
    console.log([
      map['api-gateway'] || '0',
      map['url-service'] || '0',
      map['redirect-service'] || '0',
      map['user-service'] || '0',
      map['analytics-service'] || '0'
    ].join(' '));
  " "$rss_json")"

  p95_json=$(prom_query 'histogram_quantile(0.95, sum by (le) (rate(flashurl_http_request_duration_seconds_bucket{service="api-gateway"}[1m])))')
  gw_p95=$(node -e "const d=JSON.parse(process.argv[1]); const v=d.data?.result?.[0]?.value?.[1]; console.log(v && !isNaN(Number(v)) ? (Number(v)*1000).toFixed(2) : '0');" "$p95_json")

  redis_json=$(prom_query 'redis_memory_used_bytes')
  redis_mib=$(node -e "const d=JSON.parse(process.argv[1]); const v=d.data?.result?.[0]?.value?.[1]; console.log(v ? (Number(v)/1048576).toFixed(2) : '0');" "$redis_json")

  mysql_json=$(prom_query 'mysql_global_status_threads_connected')
  mysql_threads=$(node -e "const d=JSON.parse(process.argv[1]); const v=d.data?.result?.[0]?.value?.[1]; console.log(v || '0');" "$mysql_json")

  outbox_pending=$(docker exec -e MYSQL_PWD="${URL_DB_PASSWORD:-flashurl_local_url_password}" flashurl-mysql \
    mysql -uflashurl_url -D flashurl_urls -N -e \
    "SELECT COUNT(*) FROM outbox_events WHERE status='pending';" 2>/dev/null || echo "0")

  kafka_lag=$(docker exec flashurl-kafka /opt/kafka/bin/kafka-consumer-groups.sh \
    --bootstrap-server localhost:9092 --describe --group flashurl-analytics-consumer 2>/dev/null \
    | awk '/url\.clicked/ {sum += ($6 ~ /^[0-9]+$/ ? $6 : 0)} END {print sum+0}')

  row="$i,$ts,$gw_rss,$url_rss,$red_rss,$usr_rss,$ana_rss,$gw_p95,$redis_mib,$mysql_threads,$outbox_pending,$kafka_lag"
  echo "$row" | tee -a "$OUT_CSV"

  if [ "$i" -lt $((SAMPLES - 1)) ]; then
    sleep "$INTERVAL_SEC"
  fi
done
