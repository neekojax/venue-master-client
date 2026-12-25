import { Bitcoin, Cpu, Layers3 } from "lucide-react";
import { fmt, type HashPoint, type MarketInfo, numberValue, type PricePoint, reportDate } from "../model";
import { MarketChart } from "./ReportCharts";

import { t } from "@/locales";

type Props = { date: string; market?: MarketInfo; hash?: HashPoint[]; price?: PricePoint[] };

export default function Market({ date, market, hash, price }: Props) {
  const hashDate = reportDate(market?.hashRateDate ?? null)?.format("YYYY-MM-DD") ?? date;
  const priceDate = reportDate(market?.btcPriceDate ?? null)?.format("YYYY-MM-DD") ?? date;
  const quotes = [
    {
      title: t("全网算力"),
      icon: Cpu,
      value: market?.hashRate,
      unit: "EH/s",
      change: market?.hashRateDiffPercent,
      asOf: hashDate,
    },
    {
      title: t("全网日产出"),
      icon: Layers3,
      value: market?.dailyYield,
      unit: "BTC",
      change: market?.yieldDiffPercent,
      asOf: hashDate,
    },
    {
      title: t("BTC 单价"),
      icon: Bitcoin,
      value: market?.price,
      unit: "USD",
      change: market?.priceDiffPercent,
      asOf: priceDate,
    },
  ];

  return (
    <section className="r-panel r-market">
      <div className="r-quotes">
        <div className="r-bar">
          <h2>{t("市场行情")}</h2>
          <span>{t("较前一日")}</span>
        </div>
        <div className="r-stats">
          {quotes.map(({ title, icon: Icon, value, unit, change, asOf }) => {
            const delta = numberValue(change);
            return (
              <div className="r-stat" key={title}>
                <div className="r-key">
                  <Icon aria-hidden />
                  {title}
                  {asOf !== date && <time>{asOf}</time>}
                </div>
                <div className="r-statline">
                  <b>{fmt(value)}</b>
                  <small>{unit}</small>
                  {delta !== null && (
                    <em data-loss={delta < 0 || undefined}>
                      {delta > 0 ? "↗ +" : delta < 0 ? "↘ " : ""}
                      {fmt(delta, 2, "%")}
                    </em>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <MarketChart title={t("全网算力趋势")} unit="EH/s" date={hashDate} points={hash} />
      <MarketChart title={t("BTC 价格趋势")} unit="USD" date={priceDate} points={price} />
    </section>
  );
}
