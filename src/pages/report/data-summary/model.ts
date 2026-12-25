import dayjs from "dayjs";

export type MarketInfo = {
  dailyYield: number;
  hashRate: number;
  hashRateDiffPercent: number;
  price: string;
  priceDiffPercent: number;
  yieldDiffPercent: number;
  hashRateDate: string;
  btcPriceDate: string;
};

export type EfficiencyDetail = {
  Date: string;
  Category: string;
  EffectivePower: number;
  Efficiency: number;
  DailyOutput: number;
  CumulativeOutput: number;
  TheoreticalHashrate: number;
};

export type EfficiencyStat = {
  cumulativeOutput: number;
  dailyOutput: number;
  hashEffective: number;
  totalHash: number;
  headDissPowerStats: EfficiencyDetail[];
  lastestRegionEfficiency: EfficiencyDetail[];
  mtdOutput: number;
  networkHashRate: number;
  regionPowerStat: EfficiencyDetail[];
};

export type MachineStat = {
  TotalFailure: number;
  TotalFailureRate: number;
  TotalNewFailure: number;
  TotalNewFailureRate: number;
  HeadDissMachineStats: FaultDetail[];
  lastestRegionFailure: FaultDetail[];
  RegionMachineStat: FaultDetail[];
};

export type FaultDetail = {
  Date: string;
  Category: string;
  TotalMachine: number;
  TotalFailure: number;
  NewFailure: number;
  NewFailureRate: number;
};

export type Financials = {
  category: string;
  income_usd: number;
  income_btc: number;
  hosting_fee: number;
  maintenance_fee: number;
  per_coin_cost: number;
};

export type ProfitStat = {
  dailyIncomeUSD: number;
  accumulatedDepreciationPerCoinCost: number;
  accumulatedHostingFee: number;
  accumulatedIncomeUSD: number;
  accumulatedMaintenanceFee: number;
  accumulatedPerCoinCost: number;
  dailyHeadDissFinancialsArray: Financials[];
  accumulatedRegionFinancials: Financials[];
  accumulatedHeadDissFinancials: Financials[];
  dailyRegionFinancials: Financials[];
};

export type MtdProfitStat = {
  accumulatedHostingFee: number;
  accumulatedIncomeUSD: number;
  accumulatedMaintenanceFee: number;
  accumulatedNetIncome: number;
  estimatedHostingFee: number;
  estimatedIncomeUSD: number;
  estimatedMaintenanceFee: number;
  estimatedNetIncome: number;
  dateRange: string;
};

export type HashPoint = { date: string; hashRate: number };
export type PricePoint = { date: string; openPrice: string | number };

export function reportDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
  const date = dayjs(value);
  if (date.format("YYYY-MM-DD") === value) return date;
}

export function numberValue(value: unknown) {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function fmt(value: unknown, digits = 2, suffix = "") {
  const num = numberValue(value);
  return num === null
    ? "—"
    : num.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) + suffix;
}

// 两个接口的分类顺序和覆盖范围可能不同，保留任一侧有数据的分类。
type Category = { Category: string } | { category: string };
function byCategory<T extends Category>(rows?: T[] | null) {
  return new Map((rows ?? []).map((row) => [("Category" in row ? row.Category : row.category).trim(), row]));
}

export function joinCategories<A extends Category, B extends Category>(
  first?: A[] | null,
  second?: B[] | null,
) {
  const a = byCategory(first);
  const b = byCategory(second);
  return Array.from(new Set([...a.keys(), ...b.keys()]), (name) => ({
    name,
    first: a.get(name),
    second: b.get(name),
  }));
}

export function dailyRows(date: string, power?: EfficiencyDetail[], machines?: FaultDetail[]) {
  const isSelected = (row: { Date: string }) => !row.Date || row.Date.slice(0, 10) === date;
  return joinCategories(power?.filter(isSelected), machines?.filter(isSelected)).map(
    ({ name, first: p, second: m }) => ({
      name,
      values: [
        fmt(p?.EffectivePower),
        fmt(p?.DailyOutput),
        fmt(p?.CumulativeOutput),
        fmt(m?.NewFailure, 0),
        fmt(m?.TotalFailure, 0),
        fmt(p?.Efficiency, 2, "%"),
        fmt(m?.NewFailureRate, 3, "%"),
      ],
    }),
  );
}

function endingOn(date: string, length: number) {
  const end = dayjs(date);
  return Array.from({ length }, (_, i) => end.subtract(length - 1 - i, "day").format("YYYY-MM-DD"));
}

export function marketSeries<T extends { date: string }>(
  date: string,
  points: T[] | undefined,
  read: (point: T) => unknown,
) {
  const index = new Map((points ?? []).map((p) => [p.date.slice(0, 10), numberValue(read(p))]));
  const dates = endingOn(date, 30);
  return { dates, values: dates.map((day) => index.get(day) ?? null) };
}

export function regionalTrends(date: string, power?: EfficiencyStat, faults?: MachineStat) {
  const dates = endingOn(date, 3);
  const regions = new Set(
    joinCategories(power?.regionPowerStat, faults?.RegionMachineStat).map((row) => row.name),
  );
  function collect<T extends { Date: string; Category: string }>(
    rows: T[] | undefined,
    read: (item: T) => number,
  ) {
    const values = new Map<string, number | null>();
    for (const row of rows ?? []) {
      const day = row.Date.slice(0, 10);
      if (!dates.includes(day)) continue;
      const region = row.Category.trim();
      regions.add(region);
      values.set(day + region, numberValue(read(row)));
    }
    return (day: string) => Array.from(regions, (region) => values.get(day + region) ?? null);
  }

  // 仅趋势图使用历史明细，两图共用日期、地区顺序。无记录时留空，保留真实的 0%。
  const efficiency = collect(power?.lastestRegionEfficiency, (row) => row.Efficiency);
  const failures = collect(faults?.lastestRegionFailure, (row) => row.NewFailureRate);
  return { dates, regions: [...regions], efficiency: dates.map(efficiency), failures: dates.map(failures) };
}
