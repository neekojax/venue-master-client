import type { AllSiteAnomalyStatsResponse, AnomalyWindowStat, SiteAnomalyStatsResponse } from "./api";

// The server pads missing days with zero for all three fields.
export function hasObservations(stat?: AnomalyWindowStat): stat is AnomalyWindowStat {
  return (
    !!stat &&
    Number.isFinite(stat.anomaly) &&
    (stat.onShelfMax > 0 || stat.refreshedCount > 0 || stat.anomaly !== 0)
  );
}

export function hasAnomalyHistory(data?: AllSiteAnomalyStatsResponse | SiteAnomalyStatsResponse | null) {
  if (!data) return false;
  return (
    ("siteCount" in data && data.siteCount > 0) ||
    Object.values(data.stats ?? {}).some(hasObservations) ||
    (Array.isArray(data.dailyLast30Days) && data.dailyLast30Days.some(hasObservations))
  );
}
