import { useEffect, useMemo } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button, Empty, Spin } from "antd";
import { VisualMapComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { ReactEcharts } from "@/components/react-echarts";
import { useSettingsStore } from "@/stores";
import { getLoginAccountId } from "@/utils/account-preferences";

import { t } from "@/locales";
import { fetchCustodyFeeRatioHistory } from "@/pages/custody-statistics/api";

echarts.use([VisualMapComponent]);

interface FeeRecord {
  date: string;
  hosting_ratio: number | string | null;
  power_consumption?: number | string | null;
  venue_name?: string;
}

const emptyRecords: FeeRecord[] = [];
const highRatio = 90;
const lineColor = "#2563eb";
const highColor = "#b45309";

function numericValue(value: number | string | null | undefined) {
  if (value == null || (typeof value === "string" && !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export default function ChartFee({ onVenueNameChange }: { onVenueNameChange?: (name: string) => void }) {
  const { venueId } = useParams<{ venueId: string }>();
  const id = Number(venueId);
  const organization = useSettingsStore((state) => state.poolType);
  const query = useQuery({
    queryKey: ["custody-fee-ratio-history", getLoginAccountId(), organization, id],
    enabled: Number.isSafeInteger(id) && id > 0,
    queryFn: async (): Promise<FeeRecord[]> => {
      const response = await fetchCustodyFeeRatioHistory({ venueId: id });
      return response.data?.[id] ?? [];
    },
  });
  const records = query.data ?? emptyRecords;
  const venueName = records.find((row) => row.venue_name)?.venue_name ?? "";
  useEffect(() => {
    onVenueNameChange?.(venueName);
  }, [venueName, onVenueNameChange]);

  const points = useMemo(
    () =>
      records.flatMap((row) => {
        const ratio = numericValue(row.hosting_ratio);
        // The history API uses zero until the first available fee ratio.
        if (!row.date?.trim() || ratio === null || ratio === 0) return [];
        return [{ date: row.date, ratio, power: numericValue(row.power_consumption) }];
      }),
    [records],
  );
  const latest = points[points.length - 1];
  const option = useMemo(
    () => ({
      animation: false,
      grid: { top: 12, right: 16, bottom: 6, left: 4, containLabel: true },
      tooltip: {
        trigger: "axis",
        confine: true,
        renderMode: "richText",
        formatter: (items: { dataIndex: number }[]) => {
          const point = points[items[0]?.dataIndex];
          if (!point) return "";
          return [
            point.date,
            t("托管费比例") + "  " + point.ratio.toFixed(2) + "%",
            t("功耗") + "  " + (point.power === null ? "—" : point.power + " W/TH"),
          ].join("\n");
        },
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: points.map((point) => point.date),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#dbe5f2" } },
        axisLabel: {
          color: "#64748b",
          hideOverlap: true,
          formatter: (date: string) => date.replace(/^\d{4}[-/]/, "").split(/[T ]/)[0],
        },
      },
      yAxis: {
        type: "value",
        scale: true,
        splitNumber: 4,
        axisLabel: { color: "#64748b", formatter: "{value}%" },
        splitLine: { lineStyle: { color: "#e5eaf0", type: "dashed" } },
      },
      visualMap: {
        type: "piecewise",
        show: false,
        dimension: 1,
        seriesIndex: 0,
        pieces: [
          { gte: 0, lte: highRatio, color: lineColor },
          { gt: highRatio, color: highColor },
        ],
        outOfRange: { color: lineColor },
      },
      series: [
        {
          name: t("托管费比例"),
          type: "line",
          data: points.map((point) => point.ratio),
          showSymbol: points.length === 1,
          symbol: "circle",
          symbolSize: 6,
          lineStyle: { width: 2 },
        },
      ],
    }),
    [points],
  );

  return (
    <section
      aria-label={t("托管费比例变化")}
      className="custody-fee-card mb-6 min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3"
    >
      <header className="mb-2 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h2 className="text-base font-semibold text-slate-900">{t("托管费比例变化")}</h2>
          <span className="text-xs text-slate-500">{t("近180日")}</span>
        </div>
        {latest && (
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
            <span>
              {t("最新费率:")}{" "}
              <strong className={latest.ratio > highRatio ? "text-amber-700" : "text-slate-900"}>
                {latest.ratio.toFixed(2)}%
              </strong>{" "}
              <time dateTime={latest.date}>{latest.date}</time>
            </span>
            <span>
              {t("最高费率:")} {Math.max(...points.map((point) => point.ratio)).toFixed(2)}%
            </span>
            <span>
              {t("最低费率:")} {Math.min(...points.map((point) => point.ratio)).toFixed(2)}%
            </span>
          </div>
        )}
      </header>
      {latest ? (
        <ReactEcharts
          renderer="svg"
          option={option}
          style={{ height: "var(--venue-fee-height, clamp(170px, 18vw, 220px))" }}
        />
      ) : (
        <div className="flex min-h-28 items-center justify-center gap-2 text-sm text-slate-500">
          {query.isLoading ? (
            <Spin size="small" />
          ) : query.isError ? (
            <>
              {t("托管费比例加载失败")}
              <Button size="small" onClick={() => void query.refetch()}>
                {t("重试")}
              </Button>
            </>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无数据")} />
          )}
        </div>
      )}
    </section>
  );
}
