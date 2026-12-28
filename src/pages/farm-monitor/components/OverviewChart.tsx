import { useCallback, useMemo, useState } from "react";
import { ReloadOutlined } from "@ant-design/icons";
import { Button, Radio, Spin, Tooltip, Typography } from "antd";
import { ReactEcharts } from "@/components/react-echarts";
import { FARM_STATUS_COLOR, type FarmStatus } from "../mockData";
import type { OverviewPoint, TimeRange } from "../types";

import "./OverviewChart.css";

import { t } from "@/locales";

const { Text } = Typography;

interface OverviewChartProps {
  farmName?: string;
  farmStatus?: FarmStatus;
  data: OverviewPoint[];
  timeRange: TimeRange;
  lastUpdated: string;
  loading?: boolean;
  error?: boolean;
  onTimeRangeChange: (range: TimeRange) => void;
  onRefresh: () => void;
}

const LEGEND_ITEMS = [
  { key: "theoreticalOnline", name: t("理论在架数"), color: "#1677ff", type: "dashed", visible: true },
  { key: "online", name: t("最新在线数"), color: "#52c41a", type: "solid", visible: true },
  { key: "lowHashrate", name: t("低算力数量"), color: "#fa8c16", type: "solid", visible: false },
  { key: "zeroHashrate", name: t("零算力数量"), color: "#ff4d4f", type: "solid", visible: false },
  { key: "totalHashrate", name: t("总算力 E"), color: "#722ed1", type: "solid", visible: true },
] as const;

const DEFAULT_SERIES_VISIBLE = Object.fromEntries(
  LEGEND_ITEMS.map((item) => [item.key, item.visible]),
) as Record<string, boolean>;

function formatHashrateE(value: number) {
  return `${Number(value).toFixed(4)} E`;
}

const HASHRATE_AXIS = 0;
const COUNT_AXIS = 1;

function computeAxisBounds(values: number[], axis: typeof HASHRATE_AXIS | typeof COUNT_AXIS) {
  const valid = values.filter(Number.isFinite);
  if (valid.length === 0) return {};

  // 按最小显示单位（0.0001 E 或 1 台）计算，避免相邻刻度舍入后重复。
  const factor = axis === HASHRATE_AXIS ? 10_000 : 1;
  const low = Math.round(Math.min(...valid) * factor);
  const high = Math.round(Math.max(...valid) * factor);
  const divisions = 5;

  if (axis === COUNT_AXIS && low === high) {
    const interval = Math.max(1, Math.round(high * 0.001));
    const min = Math.max(0, high - (divisions - 1) * interval);
    return { min, max: min + divisions * interval, interval };
  }

  // 算力轴至少覆盖峰值的 6%，避免日常小幅波动看起来像骤降。台数轴保留原有精度。
  const minSpanRatio = axis === HASHRATE_AXIS ? 0.06 : 0.002;
  const span = Math.max((high - low) * 1.25, high * minSpanRatio, divisions);
  const step = span / divisions;
  const magnitude = 10 ** Math.floor(Math.log10(step));
  const multiple = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 10].find((n) => n * magnitude >= step) ?? 10;
  const interval = Math.ceil(multiple * magnitude);
  const start = Math.round((low + high) / (2 * interval) - divisions / 2) * interval;
  const min = Math.max(0, start);
  return { min: min / factor, max: (min + divisions * interval) / factor, interval: interval / factor };
}

export default function OverviewChart({
  farmName,
  farmStatus = "normal",
  data,
  timeRange,
  lastUpdated,
  loading = false,
  error = false,
  onTimeRangeChange,
  onRefresh,
}: OverviewChartProps) {
  const [seriesVisible, setSeriesVisible] = useState(DEFAULT_SERIES_VISIBLE);

  const toggleSeries = useCallback((key: string) => {
    setSeriesVisible((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) return prev;
      return next;
    });
  }, []);

  const option = useMemo(() => {
    const series = LEGEND_ITEMS.filter((item) => seriesVisible[item.key]).map(
      ({ key, name, color, type }) => ({
        name,
        type: "line" as const,
        yAxisIndex: key === "totalHashrate" ? HASHRATE_AXIS : COUNT_AXIS,
        data: data.map((point) => point[key]),
        lineStyle: { type, color, width: 2 },
        itemStyle: { color },
        symbol: "none",
        smooth: true,
      }),
    );
    const valuesForAxis = (index: number) =>
      series.filter((s) => s.yAxisIndex === index).flatMap((s) => s.data);
    const hashrateValues = valuesForAxis(HASHRATE_AXIS);
    const countValues = valuesForAxis(COUNT_AXIS);

    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(255,255,255,0.96)",
        borderColor: "#e8e8e8",
        textStyle: { color: "#333" },
        formatter: (params: unknown) => {
          const items = (Array.isArray(params) ? params : [params]) as Array<{
            axisValue?: string;
            seriesIndex: number;
            value?: number;
            marker?: string;
          }>;
          if (items.length === 0) return "";
          const lines = [items[0].axisValue ?? ""];
          for (const item of items) {
            const line = series[item.seriesIndex];
            if (!line) continue;
            const value = Number(item.value ?? 0);
            const text = line.yAxisIndex === HASHRATE_AXIS ? formatHashrateE(value) : String(value);
            lines.push(
              `${item.marker ?? ""}<span style="color:${line.lineStyle.color}">${line.name}: ${text}</span>`,
            );
          }
          return lines.join("<br/>");
        },
      },
      legend: { show: false },
      grid: { left: 8, right: 8, top: 16, bottom: 32, containLabel: true },
      xAxis: {
        type: "category",
        data: data.map((d) => d.time),
        axisLine: { lineStyle: { color: "#e8e8e8" } },
        axisLabel: { color: "#8c8c8c", fontSize: 11 },
      },
      yAxis: [
        {
          type: "value",
          show: hashrateValues.length > 0,
          position: "left",
          scale: true,
          ...computeAxisBounds(hashrateValues, HASHRATE_AXIS),
          axisLine: { show: false },
          splitLine: { show: false },
          axisLabel: { color: "#8c8c8c", formatter: formatHashrateE },
        },
        {
          type: "value",
          show: countValues.length > 0,
          position: "right",
          scale: true,
          ...computeAxisBounds(countValues, COUNT_AXIS),
          axisLine: { show: false },
          splitLine: { lineStyle: { color: "#f0f0f0", type: "dashed" } },
          axisLabel: {
            color: "#8c8c8c",
            formatter: (value: number) => t("{{value}} 台", { value: value.toLocaleString("en-US") }),
          },
        },
      ],
      series,
    };
  }, [data, seriesVisible]);

  return (
    <div className="farm-overview bg-white rounded-lg border border-gray-200 p-5">
      <div className="farm-overview-header">
        <h2 className="farm-overview-heading text-lg font-semibold">
          <span className="shrink-0 text-gray-800">{t("运行概览")}</span>
          <span className="shrink-0 font-normal text-gray-300">|</span>
          <Tooltip title={farmName}>
            <span className="farm-overview-site" style={{ color: FARM_STATUS_COLOR[farmStatus] }}>
              {farmName || "—"}
            </span>
          </Tooltip>
        </h2>
        <div className="farm-overview-actions">
          <Radio.Group
            className="farm-overview-time-range"
            value={timeRange}
            onChange={(e) => onTimeRangeChange(e.target.value)}
            optionType="button"
            buttonStyle="solid"
            size="small"
            options={[
              { label: t("24小时"), value: "24h" },
              { label: t("7天"), value: "7d" },
            ]}
          />
          <Tooltip title={t("更新于 {{lastUpdated}}", { lastUpdated })}>
            <Text type="secondary" className="farm-overview-updated">
              {t("更新于 {{lastUpdated}}", { lastUpdated })}
            </Text>
          </Tooltip>
          <Button
            className="farm-overview-refresh"
            type="text"
            size="small"
            aria-label={t("刷新")}
            icon={<ReloadOutlined />}
            onClick={onRefresh}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-4 mb-3">
        {LEGEND_ITEMS.map((item) => {
          const active = seriesVisible[item.key];
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => toggleSeries(item.key)}
              className={`flex items-center gap-1.5 text-xs border-0 bg-transparent p-0 cursor-pointer transition-opacity ${
                active ? "text-gray-600 opacity-100" : "text-gray-400 opacity-45"
              }`}
              title={active ? t("点击隐藏") : t("点击显示")}
            >
              <span
                className="inline-block w-5 h-0.5"
                style={{
                  backgroundColor: active && item.type !== "dashed" ? item.color : "transparent",
                  borderTop: `2px ${item.type === "dashed" ? "dashed" : "solid"} ${item.color}`,
                  height: item.type === "dashed" ? 0 : undefined,
                  opacity: active ? 1 : 0.35,
                }}
              />
              <span className={active ? "" : "line-through"}>{item.name}</span>
            </button>
          );
        })}
      </div>
      <Spin spinning={loading}>
        {data.length ? (
          <ReactEcharts option={option} style={{ height: 280, width: "100%" }} />
        ) : (
          <div className="flex h-[280px] items-center justify-center gap-2 text-sm text-slate-500">
            {!loading &&
              (error ? (
                <>
                  {t("监控数据加载失败")}
                  <Button size="small" onClick={onRefresh}>
                    {t("重试")}
                  </Button>
                </>
              ) : (
                t("等待监控数据上报")
              ))}
          </div>
        )}
      </Spin>
    </div>
  );
}
