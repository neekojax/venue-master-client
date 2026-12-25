import { useMemo } from "react";
import { CheckCircleOutlined } from "@ant-design/icons";
import { Button, Empty, Spin, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import type { CompareFn } from "antd/es/table/interface";
import { ReactEcharts } from "@/components/react-echarts";
import type { AnomalyDailyPoint, AnomalyStats, SiteAnomalySiteListItem } from "./api";
import { hasObservations } from "./observations";
import { buildSiteMarks } from "./SiteMark";

import { t } from "@/locales";

type Site = SiteAnomalySiteListItem;
interface OverviewProps {
  site: Site | null;
  onSelect: (site: Site | null) => void;
  sites: Site[];
  sitesLoading: boolean;
  sitesError: boolean;
  retrySites: () => void;
  stats?: AnomalyStats;
  daily?: AnomalyDailyPoint[];
  trendLoading: boolean;
  trendError: boolean;
  retryTrend: () => void;
}

const windows = [
  ["yesterday", "昨日异常"],
  ["last7Days", "近7日"],
  ["last15Days", "近15日"],
  ["last30Days", "近30日"],
  ["allTime", "全时段"],
] as const;

export function RetryNotice({ retry }: { retry: () => void }) {
  return (
    <div className="anomaly-state" role="alert">
      {t("加载失败")}
      <Button size="small" onClick={retry}>
        {t("重试")}
      </Button>
    </div>
  );
}

function siteMetricSorter(field: "anomaly" | "anomalyRatio"): CompareFn<Site> {
  return (a, b, order) => {
    const aHasValue = hasObservations(a) && Number.isFinite(a[field]);
    const bHasValue = hasObservations(b) && Number.isFinite(b[field]);
    if (aHasValue && bHasValue) return a[field] - b[field];
    if (aHasValue === bHasValue) return 0;
    // Ant Design reverses the comparison in descending order. Keep missing rows last in both directions.
    const missingLast = aHasValue ? -1 : 1;
    return order === "descend" ? -missingLast : missingLast;
  };
}

function trendOption(points: AnomalyDailyPoint[], singleSite: boolean) {
  const color = singleSite ? "#0d9488" : "#4f46e5";
  const observed = points.map(hasObservations);
  return {
    grid: { left: 4, right: 12, top: 12, bottom: 0, containLabel: true },
    tooltip: {
      trigger: "axis",
      renderMode: "richText",
      confine: true,
      formatter: (params: { dataIndex: number }[]) => {
        const i = params[0]?.dataIndex;
        const point = points[i];
        if (!point) return "";
        return observed[i]
          ? [
              point.date,
              t("异常矿机数") + "  " + point.anomaly,
              t("期望在架") + "  " + point.onShelfMax,
              t("刷新数") + "  " + point.refreshedCount,
            ].join("\n")
          : [point.date, t("暂无数据")].join("\n");
      },
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: points.map((p) => p.date),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: "#dbe3ec" } },
      axisLabel: {
        hideOverlap: true,
        color: "#64748b",
        formatter: (date: string) => (date.length === 10 ? date.slice(5) : date),
      },
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      splitNumber: 4,
      axisLabel: { color: "#64748b" },
      splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } },
    },
    series: [
      {
        name: t("异常矿机数"),
        type: "line",
        smooth: false,
        connectNulls: false,
        // Isolated observations still need a visible point when both neighbours are missing.
        showSymbol: true,
        showAllSymbol: true,
        symbol: "circle",
        symbolSize: 5,
        lineStyle: { width: 1.5, color },
        itemStyle: { color, opacity: 0 },
        emphasis: { itemStyle: { opacity: 1 } },
        data: points.map((p, i) => {
          if (!observed[i]) return null;
          if (!observed[i - 1] && !observed[i + 1]) return { value: p.anomaly, itemStyle: { opacity: 1 } };
          return p.anomaly;
        }),
      },
    ],
  };
}

export function Overview({
  site,
  onSelect,
  sites,
  sitesLoading,
  sitesError,
  retrySites,
  stats,
  daily,
  trendLoading,
  trendError,
  retryTrend,
}: OverviewProps) {
  const siteMarks = useMemo(() => buildSiteMarks(sites.map((item) => item.siteCode)), [sites]);
  const chart = useMemo(
    () => (Array.isArray(daily) && daily.some(hasObservations) ? trendOption(daily, !!site) : null),
    [daily, site],
  );
  const siteColumns: ColumnsType<Site> = [
    {
      title: t("场地"),
      dataIndex: "siteName",
      ellipsis: true,
      render: (_, row) => (
        <button
          type="button"
          className="anomaly-site-name"
          title={row.siteName}
          aria-pressed={site?.siteCode === row.siteCode}
        >
          {siteMarks.get(row.siteCode)}
          <span className="anomaly-site-label">{row.siteName}</span>
        </button>
      ),
    },
    {
      title: t("异常台数"),
      dataIndex: "anomaly",
      width: 105,
      align: "right",
      defaultSortOrder: "descend",
      sorter: siteMetricSorter("anomaly"),
      render: (_, row) => (hasObservations(row) ? row.anomaly.toLocaleString() : "—"),
    },
    {
      title: t("异常率"),
      dataIndex: "anomalyRatio",
      width: 94,
      align: "right",
      sorter: siteMetricSorter("anomalyRatio"),
      render: (value: number, row) =>
        hasObservations(row) && Number.isFinite(value) ? value.toFixed(2) + "%" : "—",
    },
  ];
  return (
    <div className="anomaly-overview">
      <section className="anomaly-panel">
        <header className="anomaly-heading">
          <h2>{t("近30日异常趋势")}</h2>
          <span className="anomaly-scope" title={site?.siteName}>
            {site?.siteName ?? t("全部场地")}
          </span>
        </header>
        {trendError ? (
          <RetryNotice retry={retryTrend} />
        ) : trendLoading ? (
          <div className="anomaly-state">
            <Spin />
          </div>
        ) : (
          <div className="anomaly-trend">
            <dl className="anomaly-metrics">
              {windows.map(([key, label]) => {
                const stat = stats?.[key];
                return (
                  <div key={key} title={key === "yesterday" ? t("昨日 UTC 00:00 至当前") : undefined}>
                    <dt>{t(label)}</dt>
                    <dd>
                      {key === "yesterday" && stat && stat.refreshedCount > 0 && stat.anomaly === 0 ? (
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                          <CheckCircleOutlined />
                          {t("未发现异常")}
                        </span>
                      ) : hasObservations(stat) ? (
                        <>
                          {stat.anomaly.toLocaleString()} <small>{t("台")}</small>
                        </>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
            <div className="anomaly-plot">
              {chart ? (
                <ReactEcharts option={chart} />
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("等待监控数据上报")} />
              )}
            </div>
          </div>
        )}
      </section>
      <section className="anomaly-panel">
        <header className="anomaly-heading">
          <h2>{t("昨日场地异常")}</h2>
          <Button type="link" size="small" disabled={!site} onClick={() => onSelect(null)}>
            {t("全部场地")}
          </Button>
        </header>
        {sitesError ? (
          <RetryNotice retry={retrySites} />
        ) : (
          <Table<Site>
            size="small"
            className="anomaly-ranking"
            columns={siteColumns}
            dataSource={sites}
            loading={sitesLoading}
            rowKey="siteCode"
            pagination={false}
            scroll={{ y: 222 }}
            sortDirections={["descend", "ascend", "descend"]}
            rowClassName={(row) => (site?.siteCode === row.siteCode ? "anomaly-site-selected" : "")}
            onRow={(row) => ({ onClick: () => onSelect(row) })}
            locale={{
              emptyText: sitesLoading ? null : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无场地异常数据")} />
              ),
            }}
          />
        )}
      </section>
    </div>
  );
}
