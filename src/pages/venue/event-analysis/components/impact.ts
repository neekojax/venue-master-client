import type { CauseShareData, dailyEventImpact, EventType, SiteData, StatisticsData } from "./types";

import { t } from "@/locales";

export type ImpactMode = "daily" | "monthly";

export interface ImpactReport {
  statistics: StatisticsData;
  venue_stats: SiteData[];
  daily_stats?: dailyEventImpact[];
  cause_share: CauseShareData[];
}

// 图表、明细和 Excel 列共用同一组事件及顺序。
export const causes = {
  limit: { label: t("限电"), color: "#f3aa36" },
  high_temperature: { label: t("高温"), color: "#f06b61" },
  power: { label: t("电力"), color: "#896adf" },
  device_failure: { label: t("设备故障"), color: "#4485ef" },
  network: { label: t("网络"), color: "#20accc" },
  extreme_weather: { label: t("极端天气"), color: "#1aae90" },
  maintenance: { label: t("日常维护"), color: "#de77a9" },
  low_power: { label: t("低功耗"), color: "#8cbb53" },
  other: { label: t("其他"), color: "#97a6bb" },
} satisfies Record<EventType, { label: string; color: string }>;

export const eventTypes = Object.keys(causes) as EventType[];

export interface ImpactRow {
  label: string;
  rates: Record<EventType, number>;
  total: number;
}

function impactRow(label: string, source: SiteData | dailyEventImpact): ImpactRow {
  const rates = {} as Record<EventType, number>;
  let total = 0;
  for (const type of eventTypes) {
    const rate = source[`${type}_rate`] || 0;
    rates[type] = rate;
    total += rate;
  }
  return { label, rates, total };
}

export function venueRows(venues: SiteData[]) {
  const rows = new Map<string, ImpactRow>();
  for (const venue of venues) {
    const row = impactRow(venue.venue_name, venue);
    const previous = rows.get(row.label);
    if (previous) {
      for (const type of eventTypes) previous.rates[type] += row.rates[type];
      previous.total += row.total;
    } else {
      rows.set(row.label, row);
    }
  }
  return Array.from(rows.values());
}

// 日报按场地展示影响率，月报按日期展示每种原因占当日损失的比例。
export function chartRows(mode: ImpactMode, venues: ImpactRow[], daily: dailyEventImpact[]) {
  if (mode === "daily") return venues.filter((row) => row.total > 0).sort((a, b) => b.total - a.total);
  return daily.map((day) => impactRow(day.date.slice(5), day)).sort((a, b) => a.label.localeCompare(b.label));
}
