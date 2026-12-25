import { useId, useLayoutEffect, useMemo, useRef } from "react";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import {
  type EfficiencyStat,
  fmt,
  type HashPoint,
  type MachineStat,
  marketSeries,
  type PricePoint,
  regionalTrends,
} from "../model";
import { MoreLink } from "./GroupedTable";
import { ROUTE_PATHS } from "@/constants/common";

import { t } from "@/locales";

echarts.use([GridComponent, TooltipComponent, LineChart, BarChart, CanvasRenderer]);

const colors = ["#8263df", "#27c0a3", "#3986f0"];
const axisLabel = { color: "#5e7089", fontSize: 11, hideOverlap: true };
const splitLine = { lineStyle: { color: "#dfe6ef", type: "dashed" } };
const shortDate = (day: string) => day.slice(5).replace("-", "/");
type PlotProps = {
  title: string;
  className: string;
  group?: string;
  option: (width: number) => echarts.EChartsCoreOption;
};

function Plot({ title, className, group, option }: PlotProps) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const container = ref.current!;
    const chart = echarts.init(container);
    if (group) chart.group = group;
    function update() {
      chart.setOption(
        {
          animation: false,
          tooltip: {
            trigger: "axis",
            renderMode: "richText",
            confine: true,
            axisPointer: { type: group ? "shadow" : "line" },
          },
          grid: { top: group ? 24 : 12, left: 6, right: 10, bottom: 4, containLabel: true },
          ...option(container.clientWidth),
        },
        true,
      );
    }
    update();
    const observer = new ResizeObserver(() => {
      if (chart.getWidth() === container.clientWidth && chart.getHeight() === container.clientHeight) return;
      chart.resize();
      update();
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [group, option]);
  return <div className={className} ref={ref} role="img" aria-label={title} />;
}

type MarketProps = { title: string; date: string; unit: string; points?: Array<HashPoint | PricePoint> };

export function MarketChart({ title, date, unit, points }: MarketProps) {
  const { dates, values } = useMemo(
    () => marketSeries(date, points, (p) => ("hashRate" in p ? p.hashRate : p.openPrice)),
    [date, points],
  );
  const option = useMemo(
    () => (width: number) => {
      const color = unit === "USD" ? "#e59324" : "#2c78ef";
      return {
        xAxis: {
          type: "category",
          data: dates,
          boundaryGap: false,
          axisTick: { show: false },
          axisLine: { show: false },
          axisLabel: {
            ...axisLabel,
            interval: width > 410 ? 5 : 9,
            formatter: shortDate,
            showMaxLabel: true,
            alignMaxLabel: "right",
          },
        },
        yAxis: { type: "value", scale: true, splitNumber: 3, splitLine, axisLabel },
        series: [
          {
            name: title,
            type: "line",
            data: values,
            showSymbol: values.filter((v) => v !== null).length === 1,
            symbol: "circle",
            symbolSize: 5,
            smooth: 0.18,
            itemStyle: { color },
            lineStyle: { width: 2 },
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: color + "35" },
                { offset: 1, color: color + "02" },
              ]),
            },
            tooltip: { valueFormatter: (v: number) => fmt(v, 2, " " + unit) },
          },
        ],
      };
    },
    [dates, values, title, unit],
  );
  return (
    <section className="r-plot">
      <div className="r-bar">
        <h3>
          {title}
          <small>{unit}</small>
        </h3>
        <span>{t("近 30 日")}</span>
      </div>
      {values.some((v) => v !== null) ? (
        <Plot className="r-lines" title={title} option={option} />
      ) : (
        <div className="r-lines r-empty">{t("暂无数据")}</div>
      )}
    </section>
  );
}

type TrendProps = { date: string; power?: EfficiencyStat; machines?: MachineStat };

export function RegionalCharts({ date, power, machines }: TrendProps) {
  const group = useId();
  const { dates, regions, efficiency, failures } = useMemo(
    () => regionalTrends(date, power, machines),
    [date, power, machines],
  );
  useLayoutEffect(() => {
    echarts.connect(group);
    return () => echarts.disconnect(group);
  }, [group]);

  const charts = [
    { title: t("近三天有效率"), label: t("查看更多效率明细"), values: efficiency },
    { title: t("近三天新增故障率"), label: t("查看更多故障率明细"), values: failures },
  ];
  return (
    <div className="r-regional-plots">
      {charts.map(({ title, label, values }) => (
        <section key={title} className="r-regional">
          <div className="r-bar">
            <h3>{title}</h3>
            <MoreLink path={ROUTE_PATHS.dataSummaryList} date={date} label={label} />
          </div>
          <div className="r-legend">
            {dates.map((day, i) => (
              <span key={day}>
                <i style={{ background: colors[i] }} /> {shortDate(day)}
              </span>
            ))}
          </div>
          {values.some((series) => series.some((v) => v !== null)) ? (
            <RegionalBars
              group={group}
              title={title}
              regions={regions}
              dates={dates}
              values={values}
              fault={values === failures}
            />
          ) : (
            <div className="r-chart r-empty">{t("暂无数据")}</div>
          )}
        </section>
      ))}
    </div>
  );
}

type BarsProps = {
  group: string;
  title: string;
  regions: string[];
  dates: string[];
  values: (number | null)[][];
  fault: boolean;
};

function RegionalBars({ group, title, regions, dates, values, fault }: BarsProps) {
  const option = useMemo(
    () => (width: number) => {
      const pitch = (width - 48) / regions.length;
      const percent = (v: number) => fmt(v, fault ? 3 : 2, "%");
      return {
        xAxis: {
          type: "category",
          data: regions,
          axisTick: { show: false },
          axisLine: { lineStyle: { color: "#dfe6ef" } },
          axisLabel: { ...axisLabel, interval: 0, rotate: pitch < 64 ? 28 : 0 },
        },
        yAxis: {
          type: "value",
          min: 0,
          max: ({ max }: { max: number }) => Math.max(fault ? 0.05 : 100, max),
          splitLine,
          splitNumber: 5,
          axisLabel: { ...axisLabel, formatter: "{value}%" },
        },
        series: dates.map((day, i) => ({
          name: day,
          type: "bar",
          data: values[i],
          barMaxWidth: 32,
          barGap: "14%",
          barCategoryGap: "22%",
          itemStyle: { color: colors[i], borderRadius: [3, 3, 0, 0] },
          label: {
            show: pitch >= 168 || i === 2,
            position: "top",
            color: i === 2 ? "#1967da" : "#5e7089",
            fontSize: 11,
            fontWeight: i === 2 ? 600 : 400,
            formatter: ({ value }: { value: number }) => percent(value),
          },
          labelLayout: { hideOverlap: true },
          tooltip: { valueFormatter: percent },
        })),
      };
    },
    [regions, dates, values, fault],
  );
  return <Plot title={title} group={group} className="r-chart" option={option} />;
}
