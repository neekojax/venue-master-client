import dayjs from "dayjs";

export type FeeMode = "day" | "month";
export type Discount = "打折" | "不变" | "分润";
export type Filters = {
  venues: number[];
  favorites: boolean;
  highOnly: boolean;
  discount: Discount | "全部状态";
};

export interface FeeRecord {
  venue_id: number;
  venue_name: string;
  collection?: number;
  date: string;
  period_type: string;
  hash: number;
  income_btc: number;
  total_income_usd: number;
  net_income: number;
  power_consumption: number;
  nominal_power_consumption: number;
  power_consumption_diff: number;
  total_hosting_fee: number;
  managed_unit_price: number;
  hosting_fee_ratio: number;
  monthly_hosting_fee_ratio?: number;
  discount_status: string;
  discount_price: number;
  discount_hosting_fee_ratio: number;
  discount_cost_ratio: number;
  downclock_discount: string;
  downclock_discount_hosting_fee_ratio: number;
  downclock_discount_cost_ratio: number;
  shutdown_price: number;
  downclock_price_ranges: number[][] | null;
  downclock_before_profit: number;
  downclock_after_profit: number;
}

export const defaultFilters: Filters = {
  venues: [],
  favorites: false,
  highOnly: false,
  discount: "全部状态",
};
export const maxDays = 90;

// 日接口只接受固定区间，按服务端的自然月回推规则选取覆盖所需天数的最小区间。
export function dailyWindow(days: number, today = dayjs()) {
  const start = today.subtract(days, "day").format("YYYY-MM-DD");
  const end = today.subtract(1, "day").format("YYYY-MM-DD");
  const covers = (months: number) =>
    dayjs(new Date(today.year(), today.month() - months, today.date())).format("YYYY-MM-DD") <= start;
  const preset = [1, 3, 7].find((size) => size >= days);
  if (preset) return { start, end, range: preset + "days" };
  const months = [1, 3].find(covers) ?? 6;
  return { start, end, range: months + "month" };
}

export function monthlyWindow(month: dayjs.Dayjs, today = dayjs()) {
  return {
    start: month.startOf("month").format("YYYY-MM-DD"),
    end: (month.isSame(today, "month") ? today : month.endOf("month")).format("YYYY-MM-DD"),
  };
}

export function getPeriodRows(data: FeeRecord[], mode: FeeMode, start: string, end: string) {
  if (mode === "month") {
    // 月表展示每天正常托管费占比的均值，保留原月表口径。
    return data.map((row) => ({
      ...row,
      hosting_fee_ratio: row.monthly_hosting_fee_ratio ?? row.hosting_fee_ratio,
    }));
  }
  return data
    .filter((row) => {
      const date = row.date?.slice(0, 10);
      return date >= start && date <= end;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.venue_name.localeCompare(b.venue_name));
}

export function discountType(value: string): Discount {
  const status = String(value ?? "").toUpperCase();
  if (status.includes("DISCOUNT") || status.includes("打折")) return "打折";
  if (status.includes("PROFIT") || status.includes("分润")) return "分润";
  return "不变";
}

export function numberValue(value: unknown) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

const isHigh = (row: FeeRecord) => (numberValue(row.hosting_fee_ratio) ?? 0) > 90;

export function filterFees(rows: FeeRecord[], filters: Filters, favorites: Set<number>) {
  const selected = new Set(filters.venues);
  return rows.filter(
    (row) =>
      (!selected.size || selected.has(row.venue_id)) &&
      (!filters.highOnly || isHigh(row)) &&
      (filters.discount === "全部状态" || discountType(row.discount_status) === filters.discount) &&
      (!filters.favorites ||
        (row.collection == null ? favorites.has(row.venue_id) : Number(row.collection) === 1)),
  );
}

export function summarizeFees(rows: FeeRecord[]) {
  const venues = new Set<number>();
  const highVenues = new Set<number>();
  let total: number | null = rows.length ? 0 : null;
  let income: number | null = 0;
  let savings: number | null = rows.length ? 0 : null;
  for (const row of rows) {
    venues.add(row.venue_id);
    if (isHigh(row)) highVenues.add(row.venue_id);
    const fee = numberValue(row.total_hosting_fee);
    const revenue = numberValue(row.total_income_usd);
    total = total === null || fee === null ? null : total + fee;
    income = income === null || revenue === null ? null : income + revenue;
    if (savings === null || discountType(row.discount_status) === "不变") continue;
    // 假定用电量相同，以总托管费 / 正常单价估算用电量。缺单价时不展示不完整的节省总额。
    const base = numberValue(row.managed_unit_price);
    const price = numberValue(row.discount_price);
    if (fee === null || !base || base < 0 || !price || price < 0) savings = null;
    else savings += (fee * (base - price)) / base;
  }
  return {
    total,
    ratio: income !== null && income > 0 && total !== null ? (total / income) * 100 : null,
    venues: venues.size,
    highVenues: highVenues.size,
    savings,
  };
}

export function priceRanges(ranges: FeeRecord["downclock_price_ranges"]) {
  if (!Array.isArray(ranges)) return "";
  return ranges
    .filter((pair) => Array.isArray(pair) && pair.length >= 2)
    .map(([from, to]) => `[${Math.round(from)},${Math.round(to)}]`)
    .join(", ");
}
