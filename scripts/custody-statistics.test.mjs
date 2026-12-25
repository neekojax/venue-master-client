import assert from "node:assert/strict";
import test from "node:test";
import dayjs from "dayjs";
import {
  dailyWindow,
  monthlyWindow,
  getPeriodRows,
  filterFees,
  defaultFilters,
  summarizeFees,
} from "../src/pages/custody-statistics/statistics/fees.ts";

const records = [
  {
    venue_id: 1,
    venue_name: "North",
    date: "2026-02-27",
    total_hosting_fee: 200,
    total_income_usd: 250,
    hosting_fee_ratio: 92,
    managed_unit_price: 0.1,
    discount_status: "打折｜8折",
    discount_price: 0.08,
  },
  {
    venue_id: 1,
    venue_name: "North",
    date: "2026-02-28",
    total_hosting_fee: 100,
    total_income_usd: 150,
    hosting_fee_ratio: 95,
    managed_unit_price: 0.1,
    discount_status: "PROFIT",
    discount_price: 0.075,
  },
  {
    venue_id: 2,
    venue_name: "North 2",
    date: "2026-02-28",
    total_hosting_fee: 300,
    total_income_usd: 600,
    hosting_fee_ratio: 90,
    managed_unit_price: 0.2,
    discount_status: "不变",
    discount_price: 0,
  },
];

test("近 N 天截至昨日，短月跨月时请求能覆盖整个区间的接口", () => {
  const today = dayjs("2026-03-01");
  assert.deepEqual(dailyWindow(30, today), { range: "3month", start: "2026-01-30", end: "2026-02-28" });
  assert.equal(dailyWindow(90, dayjs("2026-04-01")).range, "3month");
  assert.equal(dailyWindow(90, dayjs("2026-05-01")).range, "6month");
  assert.equal(dailyWindow(7, today).range, "7days");
  const { range, start, end } = dailyWindow(2, today);
  assert.equal(range, "3days");
  assert.deepEqual(
    getPeriodRows(
      [...records, { ...records[0], date: "2026-02-26" }, { ...records[0], date: "2026-03-01" }],
      "day",
      start,
      end,
    ),
    [records[1], records[2], records[0]],
  );
});

test("按月取完整历史月或截至今天的本月，保留月均占比与零值", () => {
  const today = dayjs("2024-03-08");
  assert.deepEqual(monthlyWindow(today, today), { start: "2024-03-01", end: "2024-03-08" });
  const { start, end } = monthlyWindow(dayjs("2024-02-01"), today);
  assert.equal(end, "2024-02-29");
  const rows = getPeriodRows(
    [
      { ...records[0], monthly_hosting_fee_ratio: 0 },
      { ...records[1], monthly_hosting_fee_ratio: 65 },
    ],
    "month",
    start,
    end,
  );
  assert.deepEqual(
    rows.map((r) => r.hosting_fee_ratio),
    [0, 65],
  );
  assert.equal(summarizeFees(rows).highVenues, 0);
});

test("全部筛选条件取交集，严格大于 90% 才算高费率，场地按 ID 精确匹配", () => {
  const favorites = new Set([1, 2]);
  const filters = { ...defaultFilters, highOnly: true, favorites: true, venues: [1, 2] };
  assert.deepEqual(filterFees(records, filters, favorites), records.slice(0, 2));
  assert.deepEqual(filterFees(records, { ...filters, venues: [1], discount: "打折" }, favorites), [
    records[0],
  ]);
  assert.deepEqual(filterFees(records, { ...filters, discount: "分润" }, favorites), [records[1]]);
  assert.deepEqual(filterFees(records, { ...filters, venues: [2] }, favorites), []);
  assert.deepEqual(filterFees([{ ...records[0], collection: 0 }, records[1]], filters, favorites), [
    records[1],
  ]);
});

test("汇总按收益合计计算占比、按场地去重并逐条估算节省额", () => {
  const result = summarizeFees(records);
  assert.equal(result.venues, 2);
  assert.equal(result.highVenues, 1);
  assert.equal(result.total, 600);
  assert.equal(result.ratio, 60);
  assert.equal(result.savings.toFixed(2), "65.00");
});

test("无数据、零收益与缺少折扣单价分别处理", () => {
  assert.deepEqual(summarizeFees([]), { total: null, ratio: null, venues: 0, highVenues: 0, savings: null });
  const zero = summarizeFees([{ ...records[2], total_income_usd: 0, total_hosting_fee: 0 }]);
  assert.equal(zero.ratio, null);
  assert.equal(zero.total, 0);
  assert.equal(zero.savings, 0);
  assert.equal(summarizeFees([records[0], { ...records[1], discount_price: null }]).savings, null);
});
