import React, { useEffect, useState } from "react";
import dayjs from "dayjs";
import { Calendar, DollarSign, PieChart, Wallet } from "lucide-react";

import styles from "../landing.module.css";

import { t } from "@/locales";
import { fetchHomesuanli, fetchTotalLastProfitStatus } from "@/pages/mining/api.tsx";

interface MiningPoolCardProps {
  poolType: string;
}

const MiningBenefitCard: React.FC<MiningPoolCardProps> = ({ poolType }) => {
  const [lastProfitStatus, setLastProfitStatus] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [suanlilv, setSuanlilv] = useState<any>(null);

  const formatNumber = (value: any) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return "0.0000";
    return num.toLocaleString("en-US", {
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    });
  };

  const formatInt = (value: any) => {
    const num = Number(value);
    if (isNaN(num)) return "0";
    return num.toLocaleString();
  };

  const fetchData = async (poolType: string) => {
    setLoading(true);
    try {
      const [lastProfitStatusResult, suanlilvResult] = await Promise.all([
        fetchTotalLastProfitStatus(poolType),
        (async () => {
          const targetDate = dayjs()
            .subtract(dayjs().hour() < 10 ? 2 : 1, "day")
            .format("YYYY-MM-DD");
          return await fetchHomesuanli(poolType, targetDate);
        })(),
      ]);
      setLastProfitStatus(lastProfitStatusResult.data);
      setSuanlilv(suanlilvResult.data);
    } catch {
      // empty
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(poolType);
  }, [poolType]);

  if (loading) {
    return (
      <div className={`${styles.card} animate-pulse`}>
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-slate-100 rounded-lg"></div>
            <div className="w-24 h-6 bg-slate-100 rounded"></div>
          </div>
        </div>
        <div className="flex flex-col flex-1 gap-[var(--section-gap)]">
          <div className="flex-1 bg-slate-100 rounded-xl"></div>
          <div className="flex-1 bg-slate-100 rounded-xl"></div>
          <div className="flex-1 bg-slate-100 rounded-xl"></div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 rounded-xl ring-1 ring-emerald-100/50">
            <DollarSign size={20} className="text-emerald-600" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">{t("效益")}</h2>
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col gap-[var(--section-gap)]">
        {/* Yesterday Stats */}
        <div className={`${styles.tile} bg-slate-50/80 rounded-2xl border border-slate-100`}>
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1.5 flex items-center gap-2">
            <Wallet size={12} /> {t("昨日表现")}
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs text-slate-500 mb-1">{t("昨日总收益")}</div>
              <div className="text-lg font-bold text-slate-900">
                {formatNumber(lastProfitStatus?.last_day_income_statistics?.income_btc)}{" "}
                <span className="text-xs font-normal text-slate-500">BTC</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 mb-1">{t("昨日产出效率")}</div>
              <div className="text-lg font-bold text-emerald-600">
                {suanlilv?.BTCOutputPerEPower || "0.00"}{" "}
                <span className="text-xs text-emerald-500 font-normal">BTC/EH</span>
              </div>
            </div>
          </div>
        </div>

        {/* Monthly Stats */}
        <div className="flex flex-1 flex-col">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1.5 flex items-center gap-2">
            <Calendar size={12} /> {lastProfitStatus?.month}
            {t("月统计")}
          </h3>
          <div className="grid flex-1 grid-cols-2 gap-x-3 2xl:gap-x-5 gap-y-1">
            <div className="flex flex-wrap justify-between items-center gap-x-1 py-[3px] border-b border-slate-50">
              <span className="text-sm text-slate-500">{t("产出数量")}</span>
              <span className="text-sm font-bold text-slate-900">
                {formatNumber(lastProfitStatus?.month_statistics?.income_btc)} BTC
              </span>
            </div>
            <div className="flex flex-wrap justify-between items-center gap-x-1 py-[3px] border-b border-slate-50">
              <span className="text-sm text-slate-500">{t("产出价值")}</span>
              <span className="text-sm font-bold text-slate-900">
                ${formatInt(lastProfitStatus?.month_statistics?.income_usd)}
              </span>
            </div>
            <div className="flex flex-wrap justify-between items-center gap-x-1 py-[3px] border-b border-slate-50">
              <span className="text-sm text-slate-500">{t("托管运维")}</span>
              <span className="text-sm font-bold text-slate-900">
                ${formatInt(lastProfitStatus?.month_statistics?.hosting_fee)}
              </span>
            </div>
            <div className="flex flex-wrap justify-between items-center gap-x-1 py-[3px] border-b border-slate-50">
              <span className="text-sm text-slate-500">
                {t("{{value}}月托管占比", { value: lastProfitStatus?.month })}
              </span>
              <span className="text-sm font-bold text-blue-600">
                {lastProfitStatus?.month_hosting_fee_ratio}
              </span>
            </div>
          </div>
        </div>

        {/* Detailed Ratios */}
        <div className="pt-1 border-t border-slate-50">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-1.5 flex items-center gap-2">
            <PieChart size={12} /> {t("托管费占比详情")}
          </h3>
          <div className="flex flex-col gap-[calc(var(--section-gap)*0.75)]">
            <div className="flex justify-between items-center group">
              <span className="text-xs text-slate-500">{t("昨日平均")}</span>
              <div className="flex items-center gap-2 w-1/2 max-w-48">
                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-orange-400 rounded-full"
                    style={{ width: `${lastProfitStatus?.last_day_hosting_fee_ratio}%` }}
                  ></div>
                </div>
                <span className="text-xs font-bold text-slate-700 min-w-12 text-right">
                  {lastProfitStatus?.last_day_hosting_fee_ratio}
                </span>
              </div>
            </div>
            <div className="flex justify-between items-center group">
              <span className="text-xs text-slate-500">{t("昨日最高")}</span>
              <div className="flex items-center gap-2 w-1/2 max-w-48">
                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-red-500 rounded-full"
                    style={{ width: `${lastProfitStatus?.max_last_day_custody_ratio}%` }}
                  ></div>
                </div>
                <span className="text-xs font-bold text-slate-700 min-w-12 text-right">
                  {lastProfitStatus?.max_last_day_custody_ratio}%
                </span>
              </div>
            </div>
            <div className="flex justify-between items-center group">
              <span className="text-xs text-slate-500 truncate mr-2" title={t("最高场地14天平均")}>
                {t("最高场地14天平均")}
              </span>
              <div className="flex items-center gap-2 w-1/2 max-w-48">
                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-purple-500 rounded-full"
                    style={{ width: `${lastProfitStatus?.max_last_2week_custody_ratio}%` }}
                  ></div>
                </div>
                <span className="text-xs font-bold text-slate-700 min-w-12 text-right">
                  {lastProfitStatus?.max_last_2week_custody_ratio}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MiningBenefitCard;
