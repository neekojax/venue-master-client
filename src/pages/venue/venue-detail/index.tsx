import React, { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CalendarOutlined, CloudOutlined, EnvironmentOutlined, ThunderboltOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Segmented, Select, Skeleton, Spin, Tabs } from "antd";
import dayjs from "dayjs";
import { ShareError } from "@/components/reconciliation/ShareCell";
import ShareTrend from "@/components/reconciliation/ShareTrend";
import { useReconciliation } from "@/components/reconciliation/useReconciliation";
import BasicDataChart from "./components/BasicDataChart";
import BusinessReport from "./components/Business";
import ChartFail from "./components/ChartFail";
import ChartHighTemperatureImpact from "./components/ChartHighTemperatureImpact";
import ChartLimitImpact from "./components/ChartLimitImpact";
import ChartSuanli from "./components/ChartSuanli";
import {
  mapWeeklyCurvePoints,
  mapWeeklyReportItemsToRows,
  normalizeWeeklyReportResponse,
} from "./components/weeklyMock";
import type { VenueStats } from "./types";
import { useSelector, useSettingsStore } from "@/stores";
import { getLoginAccountId } from "@/utils/account-preferences";
import { externalUrl } from "@/utils/externalUrl";

import "./index.css";

import { t } from "@/locales";
import ChartFee from "@/pages/custody-statistics/statisticsDetail/components/chartFee";
import { getRecent10WeeksWeeklyReport, getVenueBasicInfo, getVenueDailyStat } from "@/pages/venue/api.tsx";
import { useVenueList } from "@/pages/venue/hook/hook";

interface SubAccount {
  pool_id: number;
  pool_name: string;
  pool_link: string;
  status: number;
}

interface VenueData {
  venue_name: string;
  address: string;
  sub_accounts: SubAccount[];
  humidity: number;
  temperature: number;
}
// import { Button, Table } from "antd";

const VenueDetail: React.FC = () => {
  const accountId = getLoginAccountId();
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const params = useParams<{ venueId: string }>();
  const venueId = params.venueId!;
  const navigate = useNavigate();
  const [curveMode, setCurveMode] = useState<"day" | "week">("day");
  const [weeklyRequested, setWeeklyRequested] = useState(false);
  const { data: venueListData } = useVenueList(poolType);
  const today = dayjs(new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date()));
  const formattedDate = today.subtract(1, "day").format("YYYY-MM-DD");
  const reconciliation = useReconciliation({
    venueId,
    start: today.subtract(30, "day").format("YYYY-MM-DD"),
    end: formattedDate,
  });
  const shares = reconciliation.sites?.get(venueId);
  const enabled = Boolean(poolType && venueId);
  const { data: basicInfo, isLoading: loading } = useQuery<VenueData>({
    queryKey: ["venue-detail-basic", accountId, poolType, venueId],
    enabled,
    queryFn: async () => (await getVenueBasicInfo(poolType, Number(venueId))).data,
  });
  const { data: stats } = useQuery<VenueStats>({
    queryKey: ["venue-detail-daily-stat", accountId, poolType, venueId, formattedDate],
    enabled,
    queryFn: async () => (await getVenueDailyStat(poolType, Number(venueId), formattedDate)).data,
  });
  const weekly = useQuery({
    queryKey: ["venue-detail-weekly", accountId, poolType, venueId],
    enabled: enabled && (curveMode === "week" || weeklyRequested),
    queryFn: async () =>
      normalizeWeeklyReportResponse((await getRecent10WeeksWeeklyReport(poolType, Number(venueId))).data),
  });
  const weeklyReport = weekly.data;
  const { effective, failure, temperature, limit, rows } = useMemo(
    () => ({
      effective: mapWeeklyCurvePoints(weeklyReport?.hashEffectiveRateCurve ?? []),
      failure: mapWeeklyCurvePoints(
        weeklyReport?.failureRateCurve ?? [],
        weeklyReport?.list.map((item) => item.averageFailureRate),
      ),
      temperature: mapWeeklyCurvePoints(weeklyReport?.highTemperatureImpactRateCurve ?? []),
      limit: mapWeeklyCurvePoints(weeklyReport?.limitImpactRateCurve ?? []),
      rows: mapWeeklyReportItemsToRows(weeklyReport?.list ?? []),
    }),
    [weeklyReport],
  );

  return (
    <div className="venue-detail-page mx-auto min-h-screen">
      {/* Header */}
      <header className="mb-8">
        <div className="flex items-center gap-4 mb-3 sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">{basicInfo?.venue_name}</h1>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <span className="px-2 py-1 bg-gray-100 rounded-md">
                {t("矿工号:")}{" "}
                {basicInfo?.sub_accounts?.map((item, index) => (
                  <span key={item.pool_id}>
                    <a href={externalUrl(item.pool_link)} target="_blank" rel="noopener noreferrer">
                      {item.pool_name}
                    </a>
                    {index !== basicInfo.sub_accounts.length - 1 && " "}
                  </span>
                ))}
              </span>
            </div>
          </div>
          <div>
            {localStorage.getItem("user_access_level") != "special" && (
              <Select
                placeholder={t("选择场地")}
                style={{ width: 200 }}
                value={venueId}
                showSearch
                filterOption={(input, option) =>
                  String(option?.label ?? "")
                    .toLowerCase()
                    .includes(input.toLowerCase())
                }
                onChange={(value) => {
                  navigate(`/venue/detail/${value}`);
                }}
                options={
                  venueListData?.data?.map((venue: any) => ({
                    label: venue.venue_name,
                    value: venue.id.toString(),
                  })) || []
                }
              />
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <EnvironmentOutlined className="text-primary" />
              <span className="text-gray-600">{basicInfo?.address || "--"}</span>
            </div>
            <div className="flex items-center gap-2">
              <CalendarOutlined className="text-primary" />
              <span className="text-gray-600">{formattedDate}</span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <CloudOutlined className="text-primary" />
              <span className="text-gray-600">
                {t("当前温度: {{value}}", { value: basicInfo?.temperature + " ℃" || "--" })}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <ThunderboltOutlined className="text-primary" />
              <span className="text-gray-600">
                {t("当前湿度: {{value}}", { value: basicInfo?.humidity + " %" || "--" })}
              </span>
            </div>
          </div>
        </div>
      </header>
      {stats ? (
        <BasicDataChart stats={stats} loading={loading} />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mb-8">
          <Skeleton active paragraph={{ rows: 5 }} />
        </div>
      )}
      {/* 图表区域 */}
      <div className="venue-chart-row mb-6 grid min-w-0 gap-4">
        <section
          aria-labelledby="venue-trend-title"
          className="venue-trends min-w-0 rounded-xl border border-slate-200 bg-white px-4 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="venue-trend-title" className="text-base font-semibold text-slate-900">
              {t("运行趋势分析")}
            </h2>
            <Segmented<"day" | "week">
              aria-label={t("统计周期")}
              value={curveMode}
              onChange={setCurveMode}
              options={[
                { label: t("近30日"), value: "day" },
                { label: t("近10周"), value: "week" },
              ]}
            />
          </div>
          <Spin spinning={curveMode === "week" && weekly.isFetching} tip={t("周报加载中...")}>
            <Tabs
              size="small"
              defaultActiveKey="effective"
              destroyOnHidden
              items={[
                {
                  key: "effective",
                  label: t("算力有效率"),
                  children: <ChartSuanli mode={curveMode} weeklyData={effective} />,
                },
                {
                  key: "failure",
                  label: t("故障率"),
                  children: <ChartFail mode={curveMode} weeklyData={failure} />,
                },
                {
                  key: "temperature",
                  label: t("高温影响"),
                  children: <ChartHighTemperatureImpact mode={curveMode} weeklyData={temperature} />,
                },
                {
                  key: "limit",
                  label: t("限电影响"),
                  children: <ChartLimitImpact mode={curveMode} weeklyData={limit} />,
                },
              ]}
            />
          </Spin>
        </section>
        {localStorage.getItem("user_access_level") !== "special" &&
          (reconciliation.loading ? (
            <section className="custody-fee-card">
              <Skeleton active />
            </section>
          ) : reconciliation.failed ? (
            <section className="custody-fee-card">
              <ShareError retry={reconciliation.retry} />
            </section>
          ) : shares ? (
            <ShareTrend key={poolType + venueId} days={Array.from(shares.days.values())} />
          ) : (
            <ChartFee />
          ))}
      </div>

      {/* 数据表格 */}
      <BusinessReport
        key={poolType + venueId}
        shares={shares}
        venueName={basicInfo?.venue_name || ""}
        weeklyRows={rows}
        onWeeklyViewChange={setWeeklyRequested}
        weeklyLoading={weekly.isFetching}
      ></BusinessReport>
    </div>
  );
};

export default VenueDetail;
