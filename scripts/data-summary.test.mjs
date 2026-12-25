import assert from "node:assert/strict";
import test from "node:test";
import {
  dailyRows,
  fmt,
  joinCategories,
  marketSeries,
  regionalTrends,
  reportDate,
} from "../src/pages/report/data-summary/model.ts";

test("daily table shows only the report date and joins fault counts by region", () => {
  const date = "2026-12-24";
  const rows = dailyRows(
    date,
    [
      {
        Date: date,
        Category: "阿曼",
        EffectivePower: 0,
        Efficiency: 96.94,
        DailyOutput: 2,
        CumulativeOutput: 22,
      },
      { Date: "2026-12-23", Category: "阿曼", Efficiency: 96.63 },
      { Date: "2026-12-22", Category: "北美", Efficiency: 98.21 },
    ],
    [
      { Date: date, Category: "印尼", NewFailure: 0, NewFailureRate: 0 },
      { Date: date, Category: " 阿曼 ", NewFailure: 5, TotalFailure: 410, NewFailureRate: 0.05 },
      { Date: "2026-12-22", Category: "阿曼", NewFailureRate: 0.03 },
    ],
  );
  assert.deepEqual(rows, [
    { name: "阿曼", values: ["0.00", "2.00", "22.00", "5", "410", "96.94%", "0.050%"] },
    { name: "印尼", values: ["—", "—", "—", "0", "—", "—", "0.000%"] },
  ]);
});

test("three-day charts share a chronological calendar and region order across years", () => {
  const result = regionalTrends(
    "2027-01-01",
    {
      regionPowerStat: [{ Category: "印尼" }],
      lastestRegionEfficiency: [
        { Date: "2027-01-01", Category: "印尼", Efficiency: 72 },
        { Date: "2026-12-30", Category: "北美", Efficiency: 0 },
        { Date: "2026-12-29", Category: "其他", Efficiency: 57 },
      ],
    },
    {
      RegionMachineStat: [{ Category: "阿曼" }],
      lastestRegionFailure: [
        { Date: "2026-12-31", Category: "阿曼", NewFailureRate: 0.05 },
        { Date: "2027-01-01", Category: "印尼", NewFailureRate: 0 },
      ],
    },
  );
  assert.deepEqual(result.dates, ["2026-12-30", "2026-12-31", "2027-01-01"]);
  assert.deepEqual(result.regions, ["印尼", "阿曼", "北美"]);
  assert.deepEqual(result.efficiency, [
    [null, null, 0],
    [null, null, null],
    [72, null, null],
  ]);
  assert.deepEqual(result.failures, [
    [null, null, null],
    [null, 0.05, null],
    [0, null, null],
  ]);
});

test("daily and accumulated costs keep unmatched categories and never pair by index", () => {
  const daily = [{ category: "风冷" }, { category: "水冷" }];
  const total = [{ category: "水冷" }, { category: "其他" }];
  assert.deepEqual(joinCategories(daily, total), [
    { name: "风冷", first: daily[0], second: undefined },
    { name: "水冷", first: daily[1], second: total[0] },
    { name: "其他", first: undefined, second: total[1] },
  ]);
});

test("market chart uses 30 calendar days ending on the quote date, leaving gaps", () => {
  const { dates, values } = marketSeries(
    "2024-03-01",
    [
      { date: "2024-03-01", openPrice: "92300.10" },
      { date: "2024-03-02", openPrice: "99999" },
      { date: "2024-02-28", openPrice: "0" },
    ],
    (p) => p.openPrice,
  );
  assert.equal(dates.length, 30);
  assert.equal(dates[0], "2024-02-01");
  assert.deepEqual(values.slice(-3), [0, null, 92300.1]);
});

test("report dates reject invalid query values and zero differs from missing data", () => {
  assert.equal(reportDate("2024-02-29").format("YYYY-MM-DD"), "2024-02-29");
  for (const bad of [null, "", "2026-02-29", "2026-00-01", "2026-01-01 00:00"])
    assert.equal(reportDate(bad), undefined);
  for (const bad of [null, undefined, "", NaN, Infinity]) assert.equal(fmt(bad, 2, "%"), "—");
  assert.equal(fmt("0", 2, "%"), "0.00%");
});
