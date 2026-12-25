import { useMemo, useState } from "react";
import { Button, Empty } from "antd";
import type { EChartsOption } from "echarts";
import { BarChart3, ChevronLeft, ChevronRight } from "lucide-react";
import { ReactEcharts } from "@/components/react-echarts";
import { causes, eventTypes, type ImpactMode, type ImpactRow } from "./impact";

import { t } from "@/locales";

const pageSize = 6;

function chartOption(rows: ImpactRow[], daily: boolean): EChartsOption {
  const categories = {
    type: "category" as const,
    data: rows.map((row) => row.label),
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: {
      color: "#52637a",
      fontSize: daily ? 12 : 11,
      hideOverlap: true,
      ...(daily ? { overflow: "truncate" as const, margin: 12, interval: 0 } : {}),
    },
  };
  const scale = {
    type: "value" as const,
    min: 0,
    max: daily ? undefined : 100,
    interval: daily ? undefined : 25,
    splitNumber: 4,
    axisLabel: { color: "#8391a5", fontSize: 11, formatter: "{value}%" },
    splitLine: { lineStyle: { color: "#e7edf5", type: "dashed" as const } },
  };
  const types = eventTypes.filter((type) => rows.some((row) => row.rates[type] > 0));
  const ends = rows.map((row) => types.filter((type) => row.rates[type] > 0).at(-1));

  return {
    animation: false,
    grid: daily
      ? { top: 2, bottom: 26, right: 64 }
      : { containLabel: true, top: 8, bottom: 6, left: 2, right: 12 },
    tooltip: {
      trigger: "axis",
      confine: true,
      axisPointer: { type: "shadow", shadowStyle: { color: "rgba(64, 115, 201, 0.06)" } },
      hideDelay: 0,
      transitionDuration: 0,
      textStyle: { fontSize: 12, color: "#334155" },
      extraCssText: "max-width:95%;white-space:normal;overflow-wrap:anywhere",
      order: "valueDesc",
      valueFormatter: (value) => Number(value).toFixed(2) + "%",
    },
    xAxis: daily ? scale : categories,
    yAxis: daily ? { ...categories, inverse: true } : scale,
    series: types.map((type) => ({
      type: "bar",
      name: causes[type].label,
      stack: "impact",
      barMaxWidth: daily ? 15 : 20,
      itemStyle: { color: causes[type].color },
      data: rows.map((row, index) => {
        const value = row.rates[type];
        if (ends[index] !== type) return value;
        return {
          value,
          itemStyle: { borderRadius: daily ? [0, 3, 3, 0] : [3, 3, 0, 0] },
          label: daily
            ? {
                show: true,
                position: "right",
                distance: 8,
                fontSize: 12,
                fontWeight: 500,
                color: "#334155",
                formatter: row.total.toFixed(2) + "%",
              }
            : undefined,
        };
      }),
    })),
    media: daily
      ? [
          { query: { maxWidth: 360 }, option: { grid: { left: 98 }, yAxis: { axisLabel: { width: 82 } } } },
          {
            query: { minWidth: 361, maxWidth: 550 },
            option: { grid: { left: 134 }, yAxis: { axisLabel: { width: 118 } } },
          },
          { option: { grid: { left: 218 }, yAxis: { axisLabel: { width: 202 } } } },
        ]
      : [],
  };
}

const StackedBarChart = ({ data, mode }: { data: ImpactRow[]; mode: ImpactMode }) => {
  const [page, setPage] = useState(0);
  const daily = mode === "daily";
  const start = page * pageSize;
  const option = useMemo(
    () => chartOption(daily ? data.slice(start, start + pageSize) : data, daily),
    [data, daily, start],
  );
  return (
    <section className="impact-panel impact-chart">
      <div className="impact-heading">
        <h3>
          <BarChart3 size={16} />
          {daily ? t("各场地影响对比") : t("月度趋势分析")}
        </h3>
        <span className="impact-unit">{daily ? t("影响率") : t("每日损失构成")}</span>
        {daily && data.length > pageSize && (
          <div className="impact-chart-pages">
            <span>
              {start + 1}–{Math.min(start + pageSize, data.length)} / {data.length}
            </span>
            <Button
              size="small"
              aria-label={t("上一页")}
              icon={<ChevronLeft size={14} />}
              disabled={start === 0}
              onClick={() => setPage(page - 1)}
            />
            <Button
              size="small"
              aria-label={t("下一页")}
              icon={<ChevronRight size={14} />}
              disabled={start + pageSize >= data.length}
              onClick={() => setPage(page + 1)}
            />
          </div>
        )}
      </div>
      {data.some((row) => row.total > 0) ? (
        <ReactEcharts className="impact-bars" option={option} />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无数据")} />
      )}
    </section>
  );
};
export default StackedBarChart;
