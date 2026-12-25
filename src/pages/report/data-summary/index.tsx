import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { LoadingOutlined } from "@ant-design/icons";
import { useQueries } from "@tanstack/react-query";
import { Alert, Button, DatePicker, message } from "antd";
import dayjs from "dayjs";
import { toPng } from "html-to-image";
import { ArrowLeft, Download, Image } from "lucide-react";
import {
  fetchBtcMarketInfo,
  fetchBtcPrice,
  fetchEfficiencyStat,
  fetchHashRateTrend,
  fetchMachineStat,
  fetchMtdProfitStat,
  fetchProfitStat,
} from "../api";
import Financials from "./components/Financials";
import Market from "./components/Market";
import Operations from "./components/Operations";
import OverviewModel from "./components/OverviewModel";
import {
  type EfficiencyStat,
  type HashPoint,
  type MachineStat,
  type MarketInfo,
  type MtdProfitStat,
  type PricePoint,
  type ProfitStat,
  reportDate,
} from "./model";
import { useSelector, useSettingsStore } from "@/stores";

import "./summary.css";

import { t } from "@/locales";

function defaultDate() {
  const now = dayjs();
  return now.subtract(now.hour() >= 10 ? 1 : 2, "day");
}

function useReport(date: string, poolType: string) {
  const query = <T,>(key: string, load: () => Promise<{ data: T }>, pool?: string) => ({
    queryKey: ["data-summary", key, date, pool],
    queryFn: async () => (await load()).data ?? null,
  });
  return useQueries({
    queries: [
      query<MarketInfo>("market", () => fetchBtcMarketInfo(date)),
      query<HashPoint[]>("hashrate", () => fetchHashRateTrend(date)),
      query<PricePoint[]>("price", () => fetchBtcPrice(date)),
      query<EfficiencyStat>("efficiency", () => fetchEfficiencyStat(date, poolType), poolType),
      query<MachineStat>("machines", () => fetchMachineStat(date, poolType), poolType),
      query<ProfitStat>("profit", () => fetchProfitStat(date, poolType), poolType),
      query<MtdProfitStat>("month", () => fetchMtdProfitStat(date, poolType), poolType),
    ],
  });
}

export default function DataSummary() {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const [params, setParams] = useSearchParams();
  const [initialDate] = useState(defaultDate);
  const selected = reportDate(params.get("date")) ?? initialDate;
  const date = selected.format("YYYY-MM-DD");
  const queries = useReport(date, poolType);
  const [market, hash, price, power, machines, profit, month] = queries;
  const loading = queries.some((q) => q.isFetching);
  const failed = queries.filter((q) => q.isError);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  async function handleSaveImage() {
    if (!containerRef.current || saving) return;
    setSaving(true);
    try {
      const url = await toPng(containerRef.current, {
        filter: (node) => !(node instanceof Element && node.hasAttribute("data-no-export")),
        backgroundColor: "#fff",
        pixelRatio: 2,
      });
      const link = document.createElement("a");
      link.download = t("数据总览-{{value}}.png", { value: date });
      link.href = url;
      link.click();
    } catch {
      message.error(t("保存图片失败，请重试"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div ref={containerRef} id="ops-daily-report" data-print={preview || undefined} aria-busy={loading}>
      <header className="r-top">
        <div className="r-name">
          <h1>{t("数据概览")}</h1>
          {preview && <time>{date}</time>}
        </div>
        <div className="r-tools" data-no-export>
          {preview ? (
            <>
              <Button disabled={saving} onClick={() => setPreview(false)} icon={<ArrowLeft />}>
                {t("返回概览")}
              </Button>
              <Button
                type="primary"
                icon={<Download />}
                onClick={handleSaveImage}
                loading={saving}
                disabled={loading || !!failed.length}
              >
                {t("保存为图片")}
              </Button>
            </>
          ) : (
            <>
              <DatePicker
                value={selected}
                aria-label={t("报表日期")}
                allowClear={false}
                suffixIcon={loading ? <LoadingOutlined spin /> : undefined}
                onChange={(value) => {
                  if (!value) return;
                  const next = new URLSearchParams(params);
                  next.set("date", value.format("YYYY-MM-DD"));
                  setParams(next, { replace: true });
                }}
              />
              <OverviewModel key={poolType + date} chartDate={date} />
              <Button
                type="primary"
                icon={<Image />}
                onClick={() => setPreview(true)}
                disabled={loading || !!failed.length}
              >
                {t("图片预览")}
              </Button>
            </>
          )}
        </div>
      </header>
      {!!failed.length && (
        <Alert
          type="warning"
          showIcon
          message={t("部分数据加载失败")}
          action={
            <Button
              size="small"
              loading={failed.some((q) => q.isFetching)}
              onClick={() => failed.forEach((q) => q.refetch())}
            >
              {t("重试")}
            </Button>
          }
        />
      )}
      <Market
        date={date}
        market={market.data ?? undefined}
        hash={hash.data ?? undefined}
        price={price.data ?? undefined}
      />
      <Operations date={date} power={power.data ?? undefined} machines={machines.data ?? undefined} />
      <Financials
        date={date}
        poolType={poolType}
        profit={profit.data ?? undefined}
        month={month.data ?? undefined}
      />
    </div>
  );
}
