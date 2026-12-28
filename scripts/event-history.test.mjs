import assert from "node:assert/strict";
import test from "node:test";
import { compareEventHistory } from "../src/pages/venue/event-history/compare.ts";

const field = (name, old, next) => ({ name, old, new: next });
const snapshot = (values, action = "update") => ({
  action,
  actor: "operator",
  created_at: "2026-12-03 01:55:11",
  snapshot: true,
  fields: Object.entries(values).map(([name, next]) => field(name, null, next)),
});

test("旧版相邻履历只列出实际变化的字段，区分空值和零", () => {
  const created = snapshot(
    {
      start_time: "2026-12-02 23:00",
      end_time: "",
      log_type: "电力",
      impact_count: "360",
      impact_power_loss: "0",
      event_reason: "电站变压器故障",
      resolution_measures: "未恢复",
    },
    "create",
  );
  const updated = snapshot({
    end_time: "2026-12-03 01:45",
    log_type: "电力",
    impact_count: "360",
    impact_power_loss: "12086.25",
    event_reason: "变压器故障",
    resolution_measures: "已恢复",
  });
  const items = [updated, created];
  const original = structuredClone(items);
  const { records, hasInitialValues } = compareEventHistory(items);
  assert.equal(hasInitialValues, true);
  assert.equal(records.length, 1);
  assert.deepEqual(records[0].fields, [
    field("end_time", "", "2026-12-03 01:45"),
    field("impact_power_loss", "0", "12086.25"),
    field("event_reason", "电站变压器故障", "变压器故障"),
    field("resolution_measures", "未恢复", "已恢复"),
  ]);
  const expanded = compareEventHistory(items, true).records;
  assert.deepEqual(expanded[0], records[0]);
  assert.equal(expanded[1].fields.length, created.fields.length);
  assert.deepEqual(items, original);
});

test("同一秒的部分提交沿用接口顺序，漏传字段保留原值，主动清空单独显示", () => {
  const history = [
    snapshot({ event_reason: "", impact_count: "2" }),
    snapshot({ impact_count: "2" }),
    snapshot({ event_reason: "断电", impact_count: "1" }),
  ];
  assert.deepEqual(
    compareEventHistory(history).records.map((item) => item.fields),
    [[field("event_reason", "断电", "")], [field("impact_count", "1", "2")]],
  );
});

test("首次记录的字段没有可比值，显示初始值时才出现，不跨事件沿用", () => {
  const initial = snapshot({ impact_count: "0" });
  const next = snapshot({ impact_count: "1", event_reason: "检修" });
  assert.deepEqual(compareEventHistory([next, initial]).records[0].fields, [field("impact_count", "0", "1")]);
  assert.deepEqual(
    compareEventHistory([next, initial], true).records[0].fields[1],
    field("event_reason", undefined, "检修"),
  );
  assert.deepEqual(compareEventHistory([next]), { records: [], hasInitialValues: true });
  assert.deepEqual(compareEventHistory([]), { records: [], hasInitialValues: false });
});

test("空操作、数值精度和布尔或日期格式差异不产生修改行", () => {
  const before = snapshot({
    start_time: "2026-12-02 23:00",
    impact_count: "360",
    impact_power_loss: "0",
    is_sleep: "0",
  });
  const after = snapshot({
    start_time: "2026-12-02T23:00:00",
    impact_count: "360.00",
    impact_power_loss: "0.000",
    is_sleep: "false",
  });
  assert.deepEqual(compareEventHistory([after, before]).records, []);
  assert.equal(compareEventHistory([after, before], true).records.length, 1);
});

test("新旧混排时保留审计记录的真实前值，后续旧版记录以最新值为准", () => {
  const audit = {
    ...snapshot({}),
    snapshot: false,
    fields: [
      field("event_reason", null, "故障"),
      field("impact_count", "3", "4"),
      field("end_time", "01:45", null),
    ],
  };
  const history = [
    snapshot({ event_reason: "检修", impact_count: "4", end_time: "02:00" }),
    audit,
    snapshot({ event_reason: "停电", impact_count: "2" }, "create"),
  ];
  assert.deepEqual(
    compareEventHistory(history).records.map((item) => item.fields),
    [[field("event_reason", "故障", "检修"), field("end_time", null, "02:00")], audit.fields],
  );
});
