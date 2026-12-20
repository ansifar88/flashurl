"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatNumber, formatShortDate } from "@/lib/utils/url";

export interface TrafficChartDatum {
  date: string;
  clicks: number;
}

interface TrafficChartProps {
  data: TrafficChartDatum[];
  height?: number;
  seriesLabel?: string;
  unitLabel?: string;
}

export function TrafficChart({
  data,
  height = 250,
  seriesLabel = "Clicks",
  unitLabel = "clicks",
}: TrafficChartProps) {
  const formatted = data.map((point) => ({
    ...point,
    label: formatShortDate(point.date),
  }));

  return (
    <div className="traffic-chart-wrap" style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={formatted}
          margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
        >
          <defs>
            <linearGradient id="flashurlTealFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0d9488" stopOpacity={0.22} />
              <stop offset="95%" stopColor="#0d9488" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke="#edf1f1"
          />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "#7d8d8c" }}
            tickLine={false}
            axisLine={{ stroke: "#e5ebeb" }}
            minTickGap={22}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "#7d8d8c" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#ffffff",
              border: "1px solid #d8e2e1",
              borderRadius: "10px",
              boxShadow: "0 8px 24px rgba(20, 48, 48, 0.08)",
              fontSize: "12px",
              color: "#172b2b",
            }}
            formatter={(value) => [
              `${formatNumber(Number(value ?? 0))} ${unitLabel}`,
              seriesLabel,
            ]}
            labelFormatter={(label, payload) => {
              const rawDate = payload?.[0]?.payload?.date as string | undefined;
              return rawDate ? `${label} (${rawDate})` : String(label);
            }}
          />
          <Area
            type="monotone"
            dataKey="clicks"
            stroke="#0d9488"
            strokeWidth={2.2}
            fill="url(#flashurlTealFill)"
            activeDot={{ r: 5, fill: "#0d9488", stroke: "#fff", strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
