import assert from "node:assert/strict";
import test from "node:test";
import { monitorSiteState } from "../src/components/monitor-site-state/state.ts";
import { hasAnomalyHistory } from "../src/pages/abnormal-analysis/observations.ts";

test("wait for all sources before showing a full-page empty state", () => {
  assert.equal(monitorSiteState(false, "pending"), "loading");
  assert.equal(monitorSiteState(false, "success", "pending", "success"), "loading");
  assert.equal(monitorSiteState(false, "success", "success", "pending"), "loading");
  assert.equal(monitorSiteState(false, "success"), "empty");
  assert.equal(monitorSiteState(false, "success", "success", "success"), "empty");
});

test("errors never imply there are no sites, and usable data stays visible", () => {
  assert.equal(monitorSiteState(false, "error"), "error");
  assert.equal(monitorSiteState(false, "success", "error", "success"), "error");
  assert.equal(monitorSiteState(true, "success", "error", "success"), "ready");
  assert.equal(monitorSiteState(true, "error", "success", "pending"), "ready");
});

test("ignore padded zeros but keep observed zero anomalies, site counts and older history", () => {
  const blank = { onShelfMax: 0, refreshedCount: 0, anomaly: 0 };
  const padded = { siteCount: 0, stats: { yesterday: blank }, dailyLast30Days: Array(30).fill(blank) };
  assert.equal(hasAnomalyHistory(null), false);
  assert.equal(hasAnomalyHistory(padded), false);
  assert.equal(hasAnomalyHistory({ ...padded, siteCount: 1 }), true);
  assert.equal(hasAnomalyHistory({ ...padded, dailyLast30Days: [{ ...blank, refreshedCount: 5 }] }), true);
  assert.equal(hasAnomalyHistory({ ...padded, stats: { allTime: { ...blank, anomaly: 4 } } }), true);
});
