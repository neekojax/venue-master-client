import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import { getLoginAccountId } from "@/utils/account-preferences";

import { fetchGet } from "@/helper/fetchHelper";
import { t } from "@/locales";

export type Metric = "profit_btc" | "hashrate_ths";
type Amounts = Record<Metric, string>;
interface Comparison {
  share_bps: number | null;
  source_total: Amounts | null;
  expected: Amounts | null;
  actual: Amounts | null;
  difference: Amounts | null;
  actual_hashrate_pct: string | null;
  actual_profit_pct: string | null;
  status: "matched" | "mismatch" | "incomplete";
}
export interface Day extends Comparison {
  settlement_date: string;
  organization: string;
  beneficiary_venue_id: number;
  venue_name: string;
  required_account_count: number;
  configured_account_count: number;
  reported_account_count: number;
  source_accounts?: {
    reconciliation_account_id: string;
    account_name: string;
    settlement: Amounts | null;
  }[];
  issues: string[];
}
export interface Week extends Comparison {
  start_date: string;
  end_date: string;
  incomplete_days: number;
  days: Day[];
}
interface VenueResult {
  organization: string;
  beneficiary_venue_id: number;
  days: Day[];
  weeks?: Omit<Week, "days">[];
}
export interface VenueShares {
  days: Map<string, Day>;
  weeks: Map<string, Week>;
}

export function share(data: Comparison, metric: Metric) {
  const value = metric === "profit_btc" ? data.actual_profit_pct : data.actual_hashrate_pct;
  return value == null ? null : value + "%";
}

export function agreed(data: Comparison) {
  return data.share_bps == null ? "—" : (data.share_bps / 100).toFixed(2) + "%";
}

export function sharePath(org: string, venueId?: string | number) {
  return "/miningPool/reconciliation/" + encodeURIComponent(org) + (venueId ? "/" + venueId : "");
}

export function getDateRange(dates: string[]) {
  const sorted = dates.filter(Boolean).sort();
  return { start: sorted[0] ?? "", end: sorted[sorted.length - 1] ?? "" };
}

interface Range {
  start: string;
  end: string;
  venueId?: string;
  weekly?: boolean;
  reloadTick?: number;
}

export function useReconciliation({ start, end, venueId, weekly = false, reloadTick = 0 }: Range) {
  const { organization, allows, isPending, error, refetch } = useOrganizationPermissions();
  const special = localStorage.getItem("user_access_level") === "special";
  const enabled = Boolean(
    !special && !error && organization && start && end && start <= end && allows("mining-hashrate:read"),
  );
  const query = useQuery({
    queryKey: ["reconciliation", getLoginAccountId(), organization, venueId, start, end, weekly, reloadTick],
    enabled,
    staleTime: 0,
    retry: 1,
    queryFn: async ({ signal }) => {
      const result = new Map<string, VenueShares>();
      // 长历史区间按整周分段，普通列表只请求一次。子账户详情在点击时另取。
      let from = start;
      while (from <= end) {
        const limit = dayjs(from).add(727, "day").format("YYYY-MM-DD");
        const to = limit < end ? limit : end;
        const { data } = await fetchGet(
          sharePath(organization) + "/summary",
          {
            start_date: from,
            end_date: to,
            venue_id: venueId,
            period: weekly ? "week" : "day",
          },
          { signal },
        );
        if (!Array.isArray(data)) throw new Error(t("对账结果与当前日报不一致"));
        for (const site of data as VenueResult[]) {
          const id = String(site.beneficiary_venue_id);
          if (site.organization !== organization || (venueId && id !== venueId))
            throw new Error(t("对账结果与当前日报不一致"));
          const info: VenueShares = result.get(id) ?? { days: new Map(), weeks: new Map() };
          for (const day of site.days) {
            if (
              day.organization !== organization ||
              day.beneficiary_venue_id !== site.beneficiary_venue_id ||
              day.settlement_date < from ||
              day.settlement_date > to
            )
              throw new Error(t("对账结果与当前日报不一致"));
            info.days.set(day.settlement_date, day);
          }
          for (const week of site.weeks ?? []) {
            const days = site.days.filter(
              (d) => d.settlement_date >= week.start_date && d.settlement_date <= week.end_date,
            );
            if (days.length !== 7) throw new Error(t("对账结果与当前日报不一致"));
            info.weeks.set(week.start_date, { ...week, days });
          }
          result.set(id, info);
        }
        if (to === end) break;
        from = dayjs(to).add(1, "day").format("YYYY-MM-DD");
      }
      return result;
    },
  });
  return {
    sites: enabled && !query.isError ? query.data : undefined,
    loading: !special && (isPending || query.isLoading),
    failed: !special && (!!error || (enabled && query.isError)),
    retry: () => {
      if (error) void refetch();
      else if (enabled) void query.refetch();
    },
  };
}
