import type { ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatClockTime } from "../utils/format";

export interface ChartPoint {
  t: number;
  value: number;
}

interface HistoryChartProps {
  title: string;
  current: ReactNode;
  data: ChartPoint[];
  color: string;
  formatValue: (value: number) => string;
  /** Fixed upper bound of the value axis. */
  max: number;
}

const AXIS_TICK = { fill: "#7c899c", fontSize: 10, fontFamily: "IBM Plex Mono" };

export function HistoryChart({ title, current, data, color, formatValue, max }: HistoryChartProps) {
  const gradientId = `fill-${title.replace(/\s+/g, "-").toLowerCase()}`;

  return (
    <figure className="chart">
      <figcaption className="chart-head">
        <span>{title}</span>
        <span className="chart-current">{current}</span>
      </figcaption>
      <div className="chart-body">
        {data.length < 2 ? (
          <div className="chart-wait">Collecting samples</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {/* Right margin leaves room for the last time label, which is centred on the edge. */}
            <AreaChart data={data} margin={{ top: 4, right: 40, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#182230" vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                domain={["dataMin", "dataMax"]}
                tickFormatter={formatClockTime}
                tick={AXIS_TICK}
                axisLine={false}
                tickLine={false}
                minTickGap={64}
              />
              {/* Explicit ticks and a hard domain: with only tickCount, Recharts
                  "nices" the axis and can label it below zero (e.g. -9%). */}
              <YAxis
                domain={[0, max]}
                ticks={[0, max / 2, max]}
                allowDataOverflow
                width={38}
                tickFormatter={formatValue}
                tick={AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                isAnimationActive={false}
                cursor={{ stroke: "#3a4a63", strokeWidth: 1 }}
                contentStyle={{
                  background: "#0e1520",
                  border: "1px solid #212d3d",
                  borderRadius: 4,
                  fontSize: 12,
                }}
                labelStyle={{ color: "#7c899c", fontFamily: "IBM Plex Mono", fontSize: 11 }}
                itemStyle={{ color: "#e8ecf3", fontFamily: "IBM Plex Mono" }}
                labelFormatter={(t) => formatClockTime(Number(t))}
                formatter={(v) => [formatValue(Number(v)), title]}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={color}
                strokeWidth={1.5}
                fill={`url(#${gradientId})`}
                isAnimationActive={false}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </figure>
  );
}
