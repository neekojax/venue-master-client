import dayjs from "dayjs";
import { type Financials, fmt, joinCategories, type MtdProfitStat, type ProfitStat } from "../model";
import GroupedTable, { MoreLink } from "./GroupedTable";
import { ROUTE_PATHS } from "@/constants/common";

import { t } from "@/locales";

type Props = { date: string; poolType: string; profit?: ProfitStat; month?: MtdProfitStat };

function amounts(row?: Financials) {
  return [row?.income_usd, row?.hosting_fee, row?.maintenance_fee, row?.per_coin_cost].map((n) => fmt(n, 0));
}

function costRows(daily?: Financials[], cumulative?: Financials[]) {
  return joinCategories(daily, cumulative).map(({ name, first, second }) => ({
    name,
    values: [...amounts(first), ...amounts(second)],
  }));
}

function Monthly({ date, poolType, month }: Omit<Props, "profit">) {
  const selected = dayjs(date);
  const start = selected.startOf("month").format("MM-DD");
  const range = month?.dateRange || start + "～" + selected.endOf("month").format("MM-DD");
  const columns = [t("产出价值"), t("托管费"), t("运维费"), t("净收益")];
  const rows = [
    {
      title: t("本月累计（MTD）"),
      period: start + "～" + selected.format("MM-DD"),
      values: [
        month?.accumulatedIncomeUSD,
        month?.accumulatedHostingFee,
        month?.accumulatedMaintenanceFee,
        month?.accumulatedNetIncome,
      ],
    },
    {
      title: t("全月预估"),
      period: range,
      values: [
        month?.estimatedIncomeUSD,
        month?.estimatedHostingFee,
        month?.estimatedMaintenanceFee,
        month?.estimatedNetIncome,
      ],
    },
  ];
  return (
    <section className="r-panel r-monthly">
      <div className="r-bar">
        <h2>
          {t("{{pool}} - 全月情况（{{range}}）", { pool: poolType === "CANG" ? "CANGO" : poolType, range })}
        </h2>
        <span>{t("单位")} USD</span>
      </div>
      <div className="r-table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("统计期间")}</th>
              {columns.map((col) => (
                <th scope="col" key={col}>
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.title}>
                <th scope="row">
                  {row.title}
                  <small>{row.period}</small>
                </th>
                {row.values.map((value, i) => (
                  <td
                    key={columns[i]}
                    data-label={columns[i]}
                    data-loss={(i === 3 && Number(value) < 0) || undefined}
                  >
                    {fmt(value, 0)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function FinancialReport({ date, poolType, profit, month }: Props) {
  const totals = [
    [t("日产出价值"), profit?.dailyIncomeUSD],
    [t("累计产出价值"), profit?.accumulatedIncomeUSD],
    [t("累计托管费"), profit?.accumulatedHostingFee],
    [t("累计运维费"), profit?.accumulatedMaintenanceFee],
    [t("累计单币成本"), profit?.accumulatedPerCoinCost],
    [t("含折旧单币成本"), profit?.accumulatedDepreciationPerCoinCost],
  ] as const;
  const groups = [
    { kind: t("地区"), rows: costRows(profit?.dailyRegionFinancials, profit?.accumulatedRegionFinancials) },
    {
      kind: t("类型"),
      rows: costRows(profit?.dailyHeadDissFinancialsArray, profit?.accumulatedHeadDissFinancials),
    },
  ];
  const columns = [t("产出价值"), t("托管费"), t("运维费"), t("单币成本")].map((label) => ({ label }));
  const periods = [t("当日"), t("累计")];
  return (
    <>
      <section className="r-panel r-finance">
        <div className="r-bar">
          <h2>
            {t("产出与成本")}
            <small>USD</small>
          </h2>
          <div className="r-finance-actions">
            <span className="r-month">
              {t("截至")} {date}
            </span>
            <MoreLink path={ROUTE_PATHS.dataSummaryProfitList} label={t("查看更多利润明细")} date={date} />
          </div>
        </div>
        <div className="r-costs">
          {totals.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <b>{fmt(value, 0)}</b>
            </div>
          ))}
        </div>
        <div className="r-wide">
          <GroupedTable title={t("产出与成本")} periods={periods} columns={columns} groups={groups} />
        </div>
        {periods.map((period, index) => (
          <div key={period} className="r-compact">
            <h3>{period}</h3>
            <GroupedTable
              title={period}
              columns={columns}
              groups={groups.map((group) => ({
                kind: group.kind,
                rows: group.rows.map((row) => ({
                  name: row.name,
                  values: row.values.slice(index * columns.length, (index + 1) * columns.length),
                })),
              }))}
            />
          </div>
        ))}
      </section>
      <Monthly date={date} poolType={poolType} month={month} />
    </>
  );
}
