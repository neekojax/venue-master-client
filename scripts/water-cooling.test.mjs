// Run with node --test scripts/water-cooling.test.mjs on Node 22.23+.
import assert from "node:assert/strict";
import test from "node:test";
import { heartbeatState, interpret, sampleQuality, series } from "../src/pages/venue/water-cooling/model.ts";
import { minuteTick, tenMinuteSlice, tickMinutes } from "../src/pages/venue/water-cooling/trend-data.ts";

const start = Date.UTC(2026, 11, 19, 12);
const at = (seconds) => new Date(start + seconds * 1000).toISOString();
const active = { code: "stop", active: true, requires_shutdown: true };
const missing = { code: "alarm", active: null, requires_shutdown: true };
const snapshot = {
  current: { sample_time: at(0), quality: "good", tt01_temperature: 30.5 },
  sync: { last_heartbeat_at: at(0) },
  points: [active, missing],
};

test("incomplete alarm states are qualified in both counts", () => {
  const state = interpret(snapshot, "good", "心跳正常", false);
  assert.equal(state.countLabel(), "已知 1 · 1 项未知");
  assert.equal(state.countLabel(true), state.countLabel());
  assert.equal(state.status(missing), "未知");
  assert.equal(state.complete, false);
  const noConfirmed = interpret({ ...snapshot, points: [missing] }, "good", "心跳正常", false);
  assert.equal(noConfirmed.countLabel(), "已知 0 · 1 项未知");
});

test("last known alarms and cached readings cannot be reported as live", () => {
  const cached = interpret(snapshot, "good", "心跳正常", true);
  assert.equal(cached.good, false);
  assert.equal(cached.status(active), "上次已激活");
  assert.equal(cached.reading(["tt01_temperature", "TT01"]).label, "上次读数");
  const stale = interpret(snapshot, "stale", "心跳正常", false);
  assert.match(stale.countLabel(), /^上次已知/);
  assert.equal(stale.reading(["tt01_temperature", "TT01"]).value, null);
  assert.equal(sampleQuality(snapshot, start + 30000), "good");
  assert.equal(sampleQuality(snapshot, start + 31000), "stale");
  assert.equal(heartbeatState(snapshot, start + 90000), "心跳正常");
  assert.equal(heartbeatState(snapshot, start + 91000), "心跳超时");
});

function hour(offset = 0) {
  const buckets = Array.from({ length: 360 }, (_, i) => ({
    unix_time: start / 1000 + offset + i * 10,
    good_count: 9,
    sample_count: 10,
  })).filter((b) => b.unix_time !== start / 1000 + 1000);
  return { start: at(offset), until: at(offset + 3605), step_seconds: 10, buckets };
}

test("recent live intervals and historical boundary intervals are distinct from gaps", () => {
  const data = hour();
  const live = series(data);
  assert.equal(live.rows.at(-1).note, "等待上报");
  assert.equal(live.rows.at(-2).note, "待更新");
  assert.equal(live.rows[100].note, "缺测");
  assert.equal(live.gaps, 1);
  assert.equal(series(data, false).rows.at(-1).note, "边界段");
  data.buckets.push({ unix_time: start / 1000 + 3600, good_count: 2, sample_count: 3 });
  assert.equal(series(data).rows.at(-1).note, "采集中");
});

test("pinned window keeps rows, counts and gaps aligned after a new upload", () => {
  const pinned = start + 900000;
  for (const offset of [0, 10]) {
    const { data } = tenMinuteSlice(series(hour(offset)), pinned);
    assert.equal(data.rows.length, 60);
    assert.equal(data.rows[0].time, pinned);
    assert.equal(data.rows.at(-1).time, pinned + 590000);
    assert.equal(data.until, at(1500));
    assert.equal(data.good, 59 * 9);
    assert.equal(data.count, 590);
    assert.equal(data.gaps, 1);
  }
});

test("only whole minutes produce labels in the ten-minute view", () => {
  const rows = tenMinuteSlice(series(hour())).data.rows;
  for (const width of [360, 800, 1600]) {
    const interval = tickMinutes(width, 10 / 60);
    const ticks = rows.map((r) => minuteTick(r.time)).filter((min) => min !== null && min % interval === 0);
    assert.equal(ticks.length, new Set(ticks).size);
    assert.ok(ticks.length > 0 && ticks.length <= 10);
    if (width >= 800) assert.equal(ticks.length, 10);
  }
});
