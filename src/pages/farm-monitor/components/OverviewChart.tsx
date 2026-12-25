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
  { name: t("理论在架数"), color: "#1677ff", type: "dashed" as const },
  { name: t("最新在线数"), color: "#52c41a", type: "solid" as const },
  { name: t("低算力数量"), color: "#fa8c16", type: "solid" as const },
  { name: t("零算力数量"), color: "#ff4d4f", type: "solid" as const },
  { name: t("总算力 E"), color: "#722ed1", type: "solid" as const },
];

const HASHRATE_SERIES_NAME = t("总算力 E");
const DEFAULT_VISIBLE_SERIES_NAMES = new Set([t("理论在架数"), t("最新在线数"), HASHRATE_SERIES_NAME]);

const DEFAULT_SERIES_VISIBLE = Object.fromEntries(
  LEGEND_ITEMS.map((item) => [item.name, DEFAULT_VISIBLE_SERIES_NAMES.has(item.name)]),
) as Record<string, boolean>;

function formatHashrateE(value: number) {
  return `${Number(value).toFixed(4)} E`;
}

/** 算力轴下限为最低算力的 50%，上限略高于最大值 */
function computeHashrateAxisBounds(values: number[]) {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length === 0) return {};

  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const span = max - min;
  const axisMin = min * 0.5;

  if (span === 0) {
    const pad = Math.max(Math.abs(max) * 0.0005, 0.00005);
    return { min: axisMin, max: max + pad };
  }

  const pad = span * 0.03;
  return { min: axisMin, max: max + pad };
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

  const toggleSeries = useCallback((name: string) => {
    setSeriesVisible((prev) => {
      const next = { ...prev, [name]: !prev[name] };
      if (!Object.values(next).some(Boolean)) return prev;
      return next;
    });
  }, []);

  const option = useMemo(() => {
    const countSeriesVisible = LEGEND_ITEMS.some(
      (item) => item.name !== HASHRATE_SERIES_NAME && seriesVisible[item.name],
    );
    const hashrateSeriesVisible = seriesVisible[HASHRATE_SERIES_NAME];
    const hashrateAxisBounds = computeHashrateAxisBounds(data.map((d) => d.totalHashrate));

    const allSeries = [
      {
        name: t("理论在架数"),
        type: "line" as const,
        yAxisIndex: 0,
        data: data.map((d) => d.theoreticalOnline),
        lineStyle: { type: "dashed" as const, color: "#1677ff", width: 2 },
        symbol: "none",
        smooth: true,
      },
      {
        name: t("最新在线数"),
        type: "line" as const,
        yAxisIndex: 0,
        data: data.map((d) => d.online),
        lineStyle: { color: "#52c41a", width: 2 },
        symbol: "circle",
        symbolSize: 4,
        smooth: true,
      },
      {
        name: t("低算力数量"),
        type: "line" as const,
        yAxisIndex: 0,
        data: data.map((d) => d.lowHashrate),
        lineStyle: { color: "#fa8c16", width: 2 },
        symbol: "circle",
        symbolSize: 4,
        smooth: true,
      },
      {
        name: t("零算力数量"),
        type: "line" as const,
        yAxisIndex: 0,
        data: data.map((d) => d.zeroHashrate),
        lineStyle: { color: "#ff4d4f", width: 2 },
        symbol: "circle",
        symbolSize: 4,
        smooth: true,
      },
      {
        name: HASHRATE_SERIES_NAME,
        type: "line" as const,
        yAxisIndex: 1,
        data: data.map((d) => d.totalHashrate),
        lineStyle: { color: "#722ed1", width: 2 },
        symbol: "circle",
        symbolSize: 4,
        smooth: true,
      },
    ];

    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(255,255,255,0.96)",
        borderColor: "#e8e8e8",
        textStyle: { color: "#333" },
        formatter: (params: unknown) => {
          const items = (Array.isArray(params) ? params : [params]) as Array<{
            axisValue?: string;
            seriesName?: string;
            value?: number;
            marker?: string;
          }>;
          if (items.length === 0) return "";
          const lines = [items[0].axisValue ?? ""];
          for (const item of items) {
            const value = Number(item.value ?? 0);
            const text = item.seriesName === HASHRATE_SERIES_NAME ? formatHashrateE(value) : String(value);
            lines.push(`${item.marker ?? ""}${item.seriesName ?? ""}: ${text}`);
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
          name: countSeriesVisible ? t("台数") : "",
          show: countSeriesVisible,
          position: "left",
          nameLocation: "middle",
          nameRotate: 90,
          nameGap: 50,
          nameTextStyle: { color: "#8c8c8c", fontSize: 12, align: "center" },
          axisLine: { show: false },
          splitLine: { lineStyle: { color: "#f0f0f0", type: "dashed" } },
          axisLabel: { color: "#8c8c8c" },
        },
        {
          type: "value",
          name: hashrateSeriesVisible ? "E" : "",
          show: hashrateSeriesVisible,
          position: "right",
          scale: true,
          ...hashrateAxisBounds,
          nameLocation: "middle",
          nameRotate: -90,
          nameGap: 44,
          nameTextStyle: { color: "#8c8c8c", fontSize: 12, align: "center" },
          axisLine: { show: false },
          splitLine: { show: false },
          axisLabel: {
            color: "#8c8c8c",
            formatter: (value: number) => formatHashrateE(value),
          },
        },
      ],
      series: allSeries.filter((s) => seriesVisible[s.name]),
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
          const active = seriesVisible[item.name];
          return (
            <button
              key={item.name}
              type="button"
              onClick={() => toggleSeries(item.name)}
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
