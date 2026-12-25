import { useMemo, useState } from "react";
import {
  AlertOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  EnvironmentOutlined,
  LineChartOutlined,
} from "@ant-design/icons";
import { Spin, Tooltip } from "antd";
import { ReactEcharts } from "@/components/react-echarts";
import {
  type CodeDistributionItem,
  formatFrequencyTooltip,
  type FrequencyPoint,
  type SiteDistributionItem,
} from "../statsUtils";
import type { FaultStatsTimeMode } from "../types";

import { t } from "@/locales";

interface FaultStatsPanelProps {
  timeMode: FaultStatsTimeMode;
  timeLabel: string;
  loading?: boolean;
  awaitingReport: boolean;
  detailError: boolean;
  siteDistribution: SiteDistributionItem[];
  frequencyPoints: FrequencyPoint[];
  codeDistribution: CodeDistributionItem[];
  selectedSiteCode?: string;
  selectedSiteName?: string;
  selectedSiteCount: number;
  onSiteSelect: (siteCode: string, siteName: string) => void;
}

export default function FaultStatsPanel({
  timeMode,
  timeLabel,
  loading = false,
  awaitingReport,
  detailError,
  siteDistribution,
  frequencyPoints,
  codeDistribution,
  selectedSiteCode,
  selectedSiteName,
  selectedSiteCount,
  onSiteSelect,
}: FaultStatsPanelProps) {
  const [hoveredCodeIndex, setHoveredCodeIndex] = useState<number | null>(null);

  const lineOption = useMemo(() => {
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(255,255,255,0.98)",
        borderColor: "#e2e8f0",
        padding: [10, 12],
        extraCssText: "box-shadow:0 4px 12px rgba(0,0,0,0.08);",
        formatter: (params: unknown) => {
          const items = (Array.isArray(params) ? params : [params]) as Array<{
            axisValue?: string;
            dataIndex?: number;
          }>;
          if (!items.length) return "";
          const idx = items[0].dataIndex ?? -1;
          return formatFrequencyTooltip(frequencyPoints[idx], items[0].axisValue);
        },
      },
      grid: { left: 8, right: 24, top: 16, bottom: 0, containLabel: true },
      xAxis: {
        type: "category",
        data: frequencyPoints.map((p) => p.label),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dbe3ec" } },
        axisLabel: {
          color: "#64748b",
          hideOverlap: true,
          fontSize: 11,
          interval: frequencyPoints.length > 12 ? "auto" : 0,
          rotate: frequencyPoints.length > 12 ? 35 : 0,
        },
      },
      yAxis: {
        type: "value",
        minInterval: 1,
        boundaryGap: ["0%", "6%"],
        name: t("故障条数"),
        nameLocation: "middle",
        nameRotate: 90,
        nameGap: 42,
        nameTextStyle: { color: "#64748b", fontSize: 12 },
        splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } },
        axisLabel: { color: "#64748b" },
      },
      series: [
        {
          type: "line",
          data: frequencyPoints.map((p) => p.count),
          smooth: true,
          showSymbol: frequencyPoints.length === 1,
          symbol: "circle",
          symbolSize: 5,
          lineStyle: { color: "#0d9488", width: 1.5 },
          itemStyle: { color: "#0d9488" },
        },
      ],
    };
  }, [frequencyPoints]);

  const pieOption = useMemo(() => {
    const activeIndex = hoveredCodeIndex;
    return {
      tooltip: {
        trigger: "item",
        formatter: t("{b}: {c} 条 ({d}%)"),
      },
      series: [
        {
          type: "pie",
          radius: ["48%", "72%"],
          center: ["50%", "50%"],
          avoidLabelOverlap: false,
          label: { show: false },
          itemStyle: { borderColor: "#fff", borderWidth: 1 },
          data: codeDistribution.map((item, index) => ({
            name: item.code,
            value: item.count,
            itemStyle: {
              color: item.color,
              opacity: activeIndex === null || activeIndex === index ? 1 : 0.35,
            },
          })),
        },
      ],
    };
  }, [codeDistribution, hoveredCodeIndex]);

  const pieCenterText = useMemo(() => {
    if (hoveredCodeIndex !== null && codeDistribution[hoveredCodeIndex]) {
      const item = codeDistribution[hoveredCodeIndex];
      return { main: `${item.percentage}%`, sub: item.code };
    }
    return { main: `${selectedSiteCount}`, sub: t("故障条数") };
  }, [codeDistribution, hoveredCodeIndex, selectedSiteCount]);

  if (!siteDistribution.length) {
    return (
      <div
        className="fault-panel flex min-h-[180px] items-center justify-center gap-2 text-sm text-slate-500"
        role="status"
      >
        {loading ? <Spin /> : awaitingReport ? t("等待监控数据上报") : t("该时段暂无故障记录")}
      </div>
    );
  }

  const noFaults =
    !loading && !detailError && !awaitingReport && frequencyPoints.length > 0 && selectedSiteCount === 0;

  return (
    <div className="fault-panel fault-monitor-overview bg-white rounded-lg border border-gray-200 p-5">
      <div className="fault-kpi-strip" aria-label={t("监控概览")}>
        <div>
          <span className="fault-kpi-label">{t("监测场地")}</span>
          <strong>{loading ? "—" : siteDistribution.length.toLocaleString()}</strong>
          <span className="fault-kpi-unit">{t("个场地")}</span>
        </div>
        <div>
          <span className="fault-kpi-label flex min-w-0 items-baseline gap-2">
            <span className="shrink-0">{t("当前场地告警")}</span>
            {selectedSiteName && (
              <span className="truncate text-[11px] font-normal text-slate-500" title={selectedSiteName}>
                {selectedSiteName}
              </span>
            )}
          </span>
          <strong>{loading ? "—" : selectedSiteCount.toLocaleString()}</strong>
          <span className="fault-kpi-unit">{t("条记录")}</span>
        </div>
        <div>
          <span className="fault-kpi-label">{t("故障编码")}</span>
          <strong>{loading ? "—" : codeDistribution.length.toLocaleString()}</strong>
          <span className="fault-kpi-unit">{t("类编码")}</span>
        </div>
      </div>
      <Spin spinning={loading} tip={t("加载中...")}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 场地分布 */}
          <div className="fault-chart-panel lg:col-span-3 bg-gray-50/80 rounded-lg border border-gray-100 p-4 flex flex-col min-h-[360px]">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-gray-200/80">
              <h3 className="text-xs font-bold text-gray-800 m-0 flex items-center gap-1.5">
                <EnvironmentOutlined className="text-gray-500" />
                {t("场地分布")}
              </h3>
              <span className="text-[10px] text-gray-400">{t("点击切换场地")}</span>
            </div>
            <div className="space-y-2 flex-1 max-h-[280px] overflow-y-auto pr-1">
              {siteDistribution.map((dist) => {
                const isSelected = dist.siteCode === selectedSiteCode;
                return (
                  <button
                    key={dist.siteCode}
                    type="button"
                    onClick={() => onSiteSelect(dist.siteCode, dist.siteName)}
                    aria-pressed={isSelected}
                    className={`w-full p-2.5 rounded-lg border transition-colors focus-visible:outline-blue-600 ${
                      isSelected
                        ? "bg-[#eaf3ff] border-[#bfd6f3]"
                        : "bg-transparent border-transparent hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex justify-between items-center text-xs mb-1.5 gap-2">
                      <span className="font-medium flex items-center gap-2 min-w-0 text-left">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? "bg-blue-600" : "bg-gray-300"}`}
                        />
                        <Tooltip title={dist.siteName} mouseEnterDelay={0.2}>
                          <span className={`truncate ${isSelected ? "text-[#1855a6]" : "text-slate-800"}`}>
                            {dist.siteName}
                          </span>
                        </Tooltip>
                      </span>
                      <span
                        className={`shrink-0 tabular-nums text-[11px] ${isSelected ? "text-[#1855a6]" : "text-slate-600"}`}
                      >
                        {t("{{count}} 条 (在架 {{siteOnShelfRatio}}%)", {
                          count: dist.count,
                          siteOnShelfRatio: dist.siteOnShelfRatio,
                        })}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200/70 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${isSelected ? "bg-blue-600" : "bg-gray-400"}`}
                        style={{ width: `${Math.min(dist.siteOnShelfRatio, 100)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="bg-slate-50 text-slate-800 ring-1 ring-inset ring-slate-200 rounded-lg p-3 mt-4 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <AlertOutlined className="text-slate-500 shrink-0" />
                <div className="min-w-0">
                  <Tooltip
                    title={t("{{value}} 故障计次", { value: selectedSiteName ?? t("当前场地") })}
                    mouseEnterDelay={0.2}
                  >
                    <div className="text-[11px] text-slate-600 truncate cursor-default">
                      {t("{{value}} 故障计次", { value: selectedSiteName ?? t("当前场地") })}
                    </div>
                  </Tooltip>
                  <div className="text-base font-semibold tabular-nums">
                    {t("{{selectedSiteCount}} 条", { selectedSiteCount: selectedSiteCount })}
                  </div>
                </div>
              </div>
              <span className="text-[11px] text-slate-600 bg-slate-100 px-2 py-1 rounded shrink-0">
                {timeLabel}
              </span>
            </div>
          </div>

          {/* 异常频次变化曲线 */}
          <div className="fault-chart-panel lg:col-span-6 bg-gray-50/80 rounded-lg border border-gray-100 p-4 flex flex-col min-h-[360px]">
            <div className="flex items-center justify-between mb-2 pb-2 border-b border-gray-200/80">
              <h3 className="text-xs font-bold text-gray-800 m-0 flex items-center gap-1.5">
                <LineChartOutlined className="text-gray-500" />
                {t("故障频次变化曲线")}
              </h3>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {timeMode === "24h" ? t("近24小时") : timeLabel}
              </span>
            </div>
            {frequencyPoints.every((p) => p.count === 0) ? (
              <div className="flex-1 flex flex-col items-center justify-center text-gray-400 text-xs min-h-[240px]">
                {noFaults ? (
                  <span className="flex items-center gap-2 text-sm text-emerald-700">
                    <CheckCircleOutlined />
                    {t("所选时段未发现故障")}
                  </span>
                ) : (
                  !loading && (detailError ? t("加载失败") : t("该时段暂无故障记录"))
                )}
              </div>
            ) : (
              <div className="relative flex-1 min-h-[240px]">
                <ReactEcharts
                  option={lineOption}
                  style={{ height: "100%", width: "100%" }}
                  className="!absolute !inset-0"
                />
              </div>
            )}
          </div>

          {/* 异常原因分布 */}
          <div className="fault-chart-panel lg:col-span-3 bg-gray-50/80 rounded-lg border border-gray-100 p-4 flex flex-col min-h-[360px]">
            <div className="flex items-center justify-between mb-2 pb-2 border-b border-gray-200/80">
              <h3 className="text-xs font-bold text-gray-800 m-0 flex items-center gap-1.5">
                <BarChartOutlined className="text-gray-500" />
                {t("故障原因分布")}
              </h3>
              <span className="text-[10px] text-gray-400">
                {t("{{length}} 类", { length: codeDistribution.length })}
              </span>
            </div>
            {codeDistribution.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-gray-400 min-h-[240px]">
                {t("暂无故障编码数据")}
              </div>
            ) : (
              <div className="flex flex-col flex-1 gap-3">
                <div className="relative flex-1 min-h-[140px]">
                  <ReactEcharts
                    option={pieOption}
                    style={{ height: "100%", width: "100%" }}
                    className="!absolute !inset-0"
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-lg font-semibold text-slate-800 tabular-nums leading-none">
                      {pieCenterText.main}
                    </span>
                    <span className="text-[11px] text-slate-500 mt-1 max-w-[72px] truncate text-center">
                      {pieCenterText.sub}
                    </span>
                  </div>
                </div>
                <div className="space-y-1 max-h-[120px] overflow-y-auto pr-1">
                  {codeDistribution.map((item, idx) => (
                    <div
                      key={item.code}
                      className={`flex items-center justify-between text-[11px] px-1 py-0.5 rounded cursor-default ${
                        hoveredCodeIndex === idx ? "bg-slate-100" : ""
                      }`}
                      onMouseEnter={() => setHoveredCodeIndex(idx)}
                      onMouseLeave={() => setHoveredCodeIndex(null)}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-gray-700 truncate font-medium">{item.code}</span>
                      </span>
                      <span className="tabular-nums font-medium text-slate-800 shrink-0 ml-1">
                        {item.count} ({item.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </Spin>
    </div>
  );
}
