import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { Button, Select, Tabs } from "antd";
import { ReactEcharts } from "@/components/react-echarts";
import { DayDrawer } from "./ShareCell";
import { agreed, type Day, type Metric, share } from "./useReconciliation";
import { formatSettlementAmount } from "@/utils/format";

import { t } from "@/locales";

const blue = "#2563eb",
  grey = "#64748b",
  orange = "#d97706";
function unitAmount(value: string | null | undefined, metric: Metric) {
  if (value == null) return "—";
  return metric === "profit_btc"
    ? formatSettlementAmount(value)
    : formatSettlementAmount((Number(value) / 1000).toFixed(5));
}

function makeOption(days: Day[], metric: Metric) {
  const dates = days.map((d) => d.settlement_date);
  const amounts = (kind: "actual" | "expected") =>
    days.map((d) => {
      const value = d[kind]?.[metric];
      return value == null ? null : Number(value) / (metric === "profit_btc" ? 1 : 1000);
    });
  const series = (name: string, data: (number | null)[], color: string, grid: number, dashed = false) => ({
    name,
    type: "line",
    xAxisIndex: grid,
    yAxisIndex: grid,
    data,
    connectNulls: false,
    symbol: "circle",
    symbolSize: 4,
    showSymbol: data.some((v, i) => v != null && data[i - 1] == null && data[i + 1] == null),
    itemStyle: { color },
    lineStyle: { type: dashed ? "dashed" : "solid", color, width: 2 },
  });
  return {
    animation: false,
    grid: [
      { left: 78, right: 22, top: 9, height: 85 },
      { left: 78, right: 22, top: 151, height: 78 },
    ],
    tooltip: { trigger: "axis", showContent: false },
    axisPointer: { link: [{ xAxisIndex: "all" }], label: { show: false } },
    xAxis: [0, 1].map((i) => ({
      gridIndex: i,
      type: "category",
      boundaryGap: false,
      data: dates,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: "#dbe5f2" } },
      axisLabel: { show: i === 1, hideOverlap: true, color: grey, formatter: (s: string) => s.slice(5) },
    })),
    yAxis: [0, 1].map((i) => ({
      gridIndex: i,
      type: "value",
      scale: true,
      splitNumber: 3,
      axisLabel: {
        color: grey,
        hideOverlap: true,
        formatter: (n: number) => (i ? Number(n.toFixed(4)) + "%" : String(Number(n.toFixed(8)))),
      },
      splitLine: { lineStyle: { type: "dashed", color: "#e5eaf0" } },
    })),
    series: [
      series(t("实际结算"), amounts("actual"), blue, 0),
      series(t("应分结算"), amounts("expected"), grey, 0, true),
      series(
        t("实际分成比例"),
        days.map((d) => {
          const value = metric === "profit_btc" ? d.actual_profit_pct : d.actual_hashrate_pct;
          return value == null ? null : Number(value);
        }),
        blue,
        1,
      ),
      series(
        t("额定分成"),
        days.map((d) => (d.share_bps == null ? null : d.share_bps / 100)),
        orange,
        1,
        true,
      ),
    ],
  };
}

export default function ShareTrend({ days }: { days: Day[] }) {
  const [metric, setMetric] = useState<Metric>("profit_btc");
  const [date, setDate] = useState<string>();
  const [opened, setOpened] = useState<Day>();
  const ref = useRef<ComponentRef<typeof ReactEcharts>>(null);
  const selected = days.find((d) => d.settlement_date === date) ?? days[days.length - 1];
  const option = useMemo(() => makeOption(days, metric), [days, metric]);
  useEffect(() => {
    const chart = ref.current?.getEChartInstance();
    if (!chart) return;
    const zr = chart.getZr();
    const locate = ({ offsetX: x, offsetY: y }: { offsetX: number; offsetY: number }) => {
      if (!chart.containPixel({ gridIndex: 0 }, [x, y]) && !chart.containPixel({ gridIndex: 1 }, [x, y]))
        return;
      return days[Number(chart.convertFromPixel({ xAxisIndex: 0 }, x))];
    };
    const hover = (e: { offsetX: number; offsetY: number }) => {
      const day = locate(e);
      if (day) setDate(day.settlement_date);
    };
    const click = (e: { offsetX: number; offsetY: number }) => {
      const day = locate(e);
      if (day) {
        setDate(day.settlement_date);
        setOpened(day);
      }
    };
    zr.on("mousemove", hover);
    zr.on("click", click);
    return () => {
      zr.off("mousemove", hover);
      zr.off("click", click);
    };
  }, [days]);
  if (!selected) return null;
  const pct = share(selected, metric);
  const difference = selected.difference?.[metric];
  const delta =
    selected.share_bps != null && pct != null
      ? Math.round(Number(pct.slice(0, -1)) * 100) - selected.share_bps
      : null;
  const unit = metric === "profit_btc" ? "BTC" : "PH/s";
  const missing = selected.configured_account_count - selected.reported_account_count;
  return (
    <section
      aria-label={t("分成核对")}
      className="custody-fee-card min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3"
    >
      <header>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            {t("分成核对")} <span className="text-xs font-normal text-slate-500">{t("近30日")}</span>
          </h2>
          <div className="flex items-center gap-1">
            <Select
              aria-label={t("结算日期")}
              size="small"
              value={selected.settlement_date}
              options={[...days]
                .reverse()
                .map((d) => ({ value: d.settlement_date, label: d.settlement_date }))}
              onChange={setDate}
            />
            <Button size="small" type="link" onClick={() => setOpened(selected)}>
              {t("查看明细")}
            </Button>
          </div>
        </div>
        <Tabs
          size="small"
          activeKey={metric}
          onChange={(key) => setMetric(key as Metric)}
          items={[
            { key: "profit_btc", label: t("收益") },
            { key: "hashrate_ths", label: t("算力") },
          ]}
          tabBarExtraContent={
            <span className="text-xs text-slate-500">
              {selected.reported_account_count} / {selected.configured_account_count} {t("户")}
            </span>
          }
        />
      </header>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
        <span>
          <span className="text-blue-600">━</span> {t("实际")} {unitAmount(selected.actual?.[metric], metric)}{" "}
          {unit}
        </span>
        <span>
          <span className="text-slate-500">┄</span> {t("应分")}{" "}
          {unitAmount(selected.expected?.[metric], metric)} {unit}
        </span>
        {difference != null ? (
          <span className={Number(difference) < 0 ? "text-red-600" : "text-slate-600"}>
            {t("差额")} {unitAmount(difference, metric)}
          </span>
        ) : (
          <span className="text-amber-700">
            {selected.share_bps == null
              ? t("比例配置异常")
              : missing
                ? t("缺 {{count}} 户", { count: missing })
                : t("账单待核实")}
          </span>
        )}
      </div>
      <div className="relative mt-1">
        <ReactEcharts ref={ref} renderer="svg" option={option} style={{ height: 260 }} />
        <div className="pointer-events-none absolute inset-x-0 top-[101px] flex flex-wrap items-center gap-x-3 text-xs tabular-nums">
          <strong>{t("分成比例对比")}</strong>
          <span>
            <span className="text-blue-600">━</span> {t("实分 {{rate}}", { rate: pct ?? "—" })}
          </span>
          <span>
            <span className="text-amber-600">┄</span> {t("额定 {{rate}}", { rate: agreed(selected) })}
          </span>
          {delta != null && (
            <span className={delta < 0 ? "text-red-600" : "text-slate-600"}>
              {t("差 {{value}} 个百分点", { value: (delta / 100).toFixed(2) })}
            </span>
          )}
        </div>
      </div>
      {opened && <DayDrawer day={opened} metric={metric} onClose={() => setOpened(undefined)} />}
    </section>
  );
}
