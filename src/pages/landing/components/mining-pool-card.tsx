import React, { useEffect, useState } from "react";
import { InfoCircleOutlined } from "@ant-design/icons";
import { Tooltip } from "antd";
import { Activity, TrendingDown, TrendingUp } from "lucide-react";

import styles from "../landing.module.css";

import { t } from "@/locales";
import { fetchTotalLastHashStatus, fetchTotalRealTimeStatus } from "@/pages/mining/api.tsx";

interface MetricRowProps {
  label: string;
  value: string;
  trend?: "up" | "down" | "neutral";
  trendValue?: string;
  highlight?: boolean;
}

const MetricRow: React.FC<MetricRowProps> = ({ label, value, trend, trendValue, highlight }) => (
  <div className="flex flex-1 justify-between items-center gap-2 py-[3px] border-b border-slate-50 last:border-0">
    <span className="text-sm text-slate-500 font-medium">{label}</span>
    <div className="flex shrink-0 items-center gap-2">
      <span className={`text-sm font-bold ${highlight ? "text-slate-900" : "text-slate-700"}`}>{value}</span>
      {trend && (
        <span
          className={`text-xs px-1.5 py-0.5 rounded flex items-center gap-0.5 ${
            trend === "up"
              ? "bg-green-100 text-green-700"
              : trend === "down"
                ? "bg-red-100 text-red-700"
                : "bg-slate-100 text-slate-600"
          }`}
        >
          {trend === "up" ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
          {trendValue}
        </span>
      )}
    </div>
  </div>
);

interface MiningPoolCardProps {
  poolType: string;
}

const MiningPoolCard: React.FC<MiningPoolCardProps> = ({ poolType }) => {
  const [realTimeStatus, setRealTimeStatus] = useState<any>(null);
  const [lastHashStatus, setLastHashStatus] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.allSettled([fetchTotalRealTimeStatus(poolType), fetchTotalLastHashStatus(poolType)]).then(
      ([realTime, history]) => {
        if (!active) return;
        setRealTimeStatus(realTime.status === "fulfilled" ? realTime.value.data : null);
        setLastHashStatus(history.status === "fulfilled" ? history.value.data : null);
        setLoading(false);
      },
    );

    return () => {
      active = false;
    };
  }, [poolType]);

  const getEfficiencyPalette = (efficiency: number) => {
    if (efficiency >= 80) return { ring: "text-green-500", text: "text-green-700" };
    if (efficiency >= 60) return { ring: "text-blue-500", text: "text-blue-700" };
    if (efficiency >= 50) return { ring: "text-yellow-500", text: "text-yellow-700" };
    if (efficiency >= 40) return { ring: "text-orange-500", text: "text-orange-700" };
    return { ring: "text-red-500", text: "text-red-700" };
  };

  const efficiencyValue = Number(realTimeStatus?.realTimeHashEfficiency) || 0;
  const palette = getEfficiencyPalette(efficiencyValue);

  if (loading) {
    return (
      <div className={`${styles.card} animate-pulse`}>
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-slate-100 rounded-lg"></div>
            <div className="w-24 h-6 bg-slate-100 rounded"></div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[0, 1].map((tile) => (
            <div
              key={tile}
              className={`${styles.tile} rounded-xl border border-transparent bg-slate-100`}
              aria-hidden="true"
            >
              <div className="mb-1 h-4" />
              <div className="h-8" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-transparent bg-slate-100 py-1.5">
          <div className={styles.gauge} />
        </div>
        <div className="flex flex-1 flex-col justify-center">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex-1 border-b border-transparent py-[3px] last:border-0">
              <div className="h-5 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-50 rounded-xl ring-1 ring-blue-100/50">
            <Activity size={20} className="text-blue-600" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">{t("效率")}</h2>
          </div>
        </div>
      </div>

      {/* Main Stats */}
      <div className="grid grid-cols-2 gap-3">
        <div
          className={`${styles.tile} [container-type:inline-size] bg-slate-50/80 rounded-2xl border border-slate-100 hover:border-blue-200 transition-colors group`}
        >
          <div className="text-xs text-slate-500 mb-1 font-semibold group-hover:text-blue-600 transition-colors flex items-center gap-1">
            <span>{t("实时总算力")}</span>
            <span className="hidden font-normal [@container(max-width:10.5rem)]:inline">PH/s</span>
            <Tooltip
              title={
                <span style={{ fontSize: 11, lineHeight: 1.6, letterSpacing: 0.2 }}>
                  {t("主矿池算力:")} {realTimeStatus?.totalMasterCurrentHashrate} PH/s
                  <br />
                  {t("备用矿池算力:")} {realTimeStatus?.totalBackUpCurrentHashrate} PH/s
                </span>
              }
            >
              <InfoCircleOutlined style={{ fontSize: 12, cursor: "pointer" }} />
            </Tooltip>
          </div>
          <div className="text-2xl font-bold text-slate-900 flex items-center gap-x-1.5 flex-wrap">
            <span>{realTimeStatus?.totalCurrentHashRate}</span>
            <span className="text-sm font-normal text-slate-500 flex items-center gap-1">
              <span className="[@container(max-width:10.5rem)]:hidden">PH/s</span>
              <Tooltip
                title={
                  <span style={{ fontSize: 11, lineHeight: 1.6, letterSpacing: 0.2 }}>
                    {t("主矿池算力:")} {realTimeStatus?.totalMasterCurrentHashrate} PH/s
                    <br />
                    {t("备用矿池算力:")} {realTimeStatus?.totalBackUpCurrentHashrate} PH/s
                  </span>
                }
              >
                <InfoCircleOutlined style={{ fontSize: 12, cursor: "pointer" }} />
              </Tooltip>
            </span>
          </div>
        </div>
        <div
          className={`${styles.tile} [container-type:inline-size] bg-slate-50/80 rounded-2xl border border-slate-100 hover:border-blue-200 transition-colors group`}
        >
          <div className="text-xs text-slate-500 mb-1 font-semibold group-hover:text-blue-600 transition-colors flex items-center gap-1">
            <span>{t("理论算力")}</span>
            <span className="hidden font-normal [@container(max-width:10.5rem)]:inline">PH/s</span>
            <Tooltip
              title={
                <span style={{ fontSize: 11, lineHeight: 1.6, letterSpacing: 0.2 }}>
                  {t("理论算力：")}
                  <br />
                  {t("总理论算力-租赁算力-仓库算力-待撤场算力")}
                </span>
              }
              overlayInnerStyle={{ minWidth: 260, maxWidth: 360, padding: "8px 12px" }}
            >
              <InfoCircleOutlined style={{ fontSize: 12, cursor: "pointer" }} />
            </Tooltip>
          </div>
          <div className="text-2xl font-bold text-slate-900 flex items-center gap-x-1.5 flex-wrap">
            <span>{realTimeStatus?.totalTheoreticalHashrate}</span>
            <span className="text-sm font-normal text-slate-500 flex items-center gap-1">
              <span className="[@container(max-width:10.5rem)]:hidden">PH/s</span>
              <Tooltip
                title={t("总理论算力: {{value}} PH/s", {
                  value: realTimeStatus?.totalRawTheoreticalHashrate,
                })}
              >
                <InfoCircleOutlined style={{ fontSize: 12, cursor: "pointer" }} />
              </Tooltip>
            </span>
          </div>
        </div>
      </div>

      {/* Main Compliance Circle */}
      <div className="flex items-center gap-4 bg-gradient-to-r from-blue-50 to-white px-3 py-1.5 rounded-2xl border border-blue-100">
        <div className={`${styles.gauge} relative shrink-0`}>
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
            <path
              className="text-blue-100"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            />
            <path
              className={`${palette.ring} drop-shadow-sm transition-colors duration-300`}
              strokeDasharray={`${efficiencyValue}, 100`}
              strokeLinecap="round"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            />
          </svg>
          <div
            className={`absolute inset-0 flex items-center justify-center text-[13px] font-bold ${palette.text}`}
          >
            {efficiencyValue}%
          </div>
        </div>
        <div>
          <div className="text-sm font-bold text-slate-900">{t("实时算力达成率")}</div>
        </div>
      </div>

      {/* Detailed List */}
      <div className="flex-1 flex flex-col justify-center">
        <MetricRow
          label={t("昨天算力达成率")}
          value={`${lastHashStatus?.last24HourEfficiency}%`}
          trend={lastHashStatus?.last24HourEfficiencyDiff > 0 ? "up" : "down"}
          trendValue={`${Math.abs(lastHashStatus?.last24HourEfficiencyDiff || 0).toFixed(2)}%`}
        />
        <MetricRow
          label={t("近一周平均算力达成率")}
          value={`${lastHashStatus?.lastWeekEfficiency}%`}
          trend={lastHashStatus?.lastWeekEfficiencyDiff > 0 ? "up" : "down"}
          trendValue={`${Math.abs(lastHashStatus?.lastWeekEfficiencyDiff || 0).toFixed(2)}%`}
        />
        <MetricRow
          label={t("{{value}}月算力达成率", { value: lastHashStatus?.lastMonth })}
          value={`${lastHashStatus?.lastMonthEfficiency}%`}
          highlight
        />
        <MetricRow
          label={t("{{value}}月算力达成率", { value: lastHashStatus?.last2Month })}
          value={`${lastHashStatus?.last2MonthEfficiency}%`}
        />
      </div>
    </div>
  );
};

export default MiningPoolCard;
