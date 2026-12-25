import { Activity, ChartPie, Coins, TriangleAlert } from "lucide-react";
import { dailyRows, type EfficiencyStat, fmt, type MachineStat } from "../model";
import GroupedTable from "./GroupedTable";
import { RegionalCharts } from "./ReportCharts";

import { t } from "@/locales";

type Props = { date: string; power?: EfficiencyStat; machines?: MachineStat };

export default function Operations({ date, power, machines }: Props) {
  const indicators = [
    {
      icon: Activity,
      label: t("算力有效率"),
      value: fmt(power?.hashEffective, 2, "%"),
      sub: t("有效算力"),
      detail: fmt(power?.totalHash, 2, " EH/s"),
    },
    {
      icon: Coins,
      label: t("日产出"),
      value: fmt(power?.dailyOutput),
      unit: "BTC",
      sub: t("本月产出"),
      detail: fmt(power?.mtdOutput, 2, " BTC"),
    },
    {
      icon: TriangleAlert,
      label: t("新增故障"),
      value: fmt(machines?.TotalNewFailure, 0),
      unit: t("台"),
      sub: t("新增故障率"),
      detail: fmt(machines?.TotalNewFailureRate, 3, "%"),
    },
    {
      icon: ChartPie,
      label: t("总故障率"),
      value: fmt(machines?.TotalFailureRate, 2, "%"),
      sub: t("总故障"),
      detail: fmt(machines?.TotalFailure, 0, " " + t("台")),
    },
  ];
  const columns = [
    { label: t("有效算力"), unit: "EH/s" },
    { label: t("日产出"), unit: "BTC" },
    { label: t("累计产出"), unit: "BTC" },
    { label: t("新增故障"), unit: t("台") },
    { label: t("总故障"), unit: t("台") },
    { label: t("算力有效率"), className: "r-kpi" },
    { label: t("新增故障率"), className: "r-kpi r-fault" },
  ];
  const groups = [
    { kind: t("地区"), rows: dailyRows(date, power?.regionPowerStat, machines?.RegionMachineStat) },
    { kind: t("类型"), rows: dailyRows(date, power?.headDissPowerStats, machines?.HeadDissMachineStats) },
  ];

  return (
    <section className="r-panel r-operations">
      <div className="r-bar">
        <h2>{t("运营表现")}</h2>
        <span className="r-period">
          {t("报表日期")} · {date}
        </span>
      </div>
      <div className="r-indicators">
        {indicators.map(({ icon: Icon, label, value, unit, sub, detail }) => (
          <div key={label}>
            <div className="r-key">
              <Icon aria-hidden />
              {label}
            </div>
            <div className="r-amount">
              <b>{value}</b>
              {unit && <small>{unit}</small>}
              <span>
                {sub}
                <strong>{detail}</strong>
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="r-ops-table">
        <GroupedTable title={t("运营表现")} columns={columns} groups={groups} />
      </div>
      <div className="r-totals">
        <span>
          {t("全网占比")} <strong>{fmt(power?.networkHashRate, 2, "%")}</strong>
        </span>
        <span>
          {t("累计产出")} <strong>{fmt(power?.cumulativeOutput, 2, " BTC")}</strong>
        </span>
      </div>
      <RegionalCharts date={date} power={power} machines={machines} />
    </section>
  );
}
