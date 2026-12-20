import { memo, useId, useMemo } from "react";
import type { Sensor } from "./api";
import type { Series } from "./model";
import { sparkPaths, trendWindow } from "./trend-data";

export const Spark = memo(function Spark({ series, sensor }: { series?: Series; sensor: Sensor }) {
  const id = useId().replace(/:/g, "");
  const paths = useMemo(() => {
    if (!series) return null;
    const values = series.rows.slice(-1800 / series.step).map((row) => row.bucket?.[sensor[0]] ?? null);
    return sparkPaths(values, series.step, sensor[3]);
  }, [series, sensor]);
  if (!paths || !series) return null;
  const color = `var(${sensor[4]})`;
  return (
    <svg className="wc-spark" aria-hidden="true" viewBox="0 0 120 44" preserveAspectRatio="none">
      <title>近 30 分钟 · {trendWindow(1, series.step)} 分钟加权均线</title>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.23} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={paths.area} fill={`url(#${id})`} />
      <path
        d={paths.line}
        stroke={color}
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={paths.end} cy={paths.tip} r={5} fill={color} opacity={0.18} />
      <circle cx={paths.end} cy={paths.tip} r={2.6} fill={color} />
    </svg>
  );
});
