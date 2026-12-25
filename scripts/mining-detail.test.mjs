import assert from "node:assert/strict";
import test from "node:test";
import {
  displayHashrate,
  displayNumber,
  getOverlappingRecordIds,
  isOpenEnded,
  splitTimestamp,
} from "../src/pages/mining/detail/record-display.ts";

test("ordinary PH/s and asset TH/s records agree without dropping fractional PH/s", () => {
  assert.equal(displayHashrate("1957.95"), "1,957.95");
  assert.equal(displayHashrate(1957950, true), "1,957.95");
  assert.equal(displayHashrate(1, true), "0.001");
  assert.equal(displayNumber(10956), "10,956");
});

test("unavailable measurements stay distinct from zero", () => {
  assert.equal(displayNumber(0), "0");
  assert.equal(displayHashrate(0, true), "0.00");
  for (const missing of [null, undefined, " ", "invalid"]) {
    assert.equal(displayNumber(missing), "—");
    assert.equal(displayHashrate(missing, true), "—");
  }
});

test("takeover time keeps the server date and UTC offset", () => {
  assert.deepEqual(splitTimestamp("2026-09-02T00:00:00+08:00"), {
    date: "2026-09-02",
    time: "00:00:00 UTC+08:00",
  });
  assert.equal(splitTimestamp("2026-09-02T02:03:04.000Z").time, "02:03:04 UTC");
  assert.equal(splitTimestamp("2026-08-26 00:00:00").time, "00:00:00");
  assert.deepEqual(splitTimestamp("2026-08-26"), { date: "2026-08-26", time: "" });
  assert.deepEqual(splitTimestamp(null), { date: "—", time: "" });
});

test("only the open-ended date marker becomes a long-term label", () => {
  assert.ok(isOpenEnded("9999-12-31 23:59:59"));
  assert.ok(isOpenEnded("9999-12-31T23:59:59+08:00"));
  assert.ok(isOpenEnded("9999-12-31"));
  assert.equal(isOpenEnded("2027-08-26 00:00:00"), false);
  assert.equal(isOpenEnded(""), false);
});

test("overlap badges cover both conflicting records and skip adjacent or empty periods", () => {
  const ids = getOverlappingRecordIds([
    { id: 1, start_time: "2026-01-01", end_time: "2026-02-01" },
    { id: 2, start_time: "2026-02-01", end_time: "" },
    { id: 3, start_time: "2026-02-13", end_time: "2026-02-15" },
    { id: 4, start_time: "2026-02-14", end_time: "2026-02-14" },
  ]);
  assert.deepEqual(ids, new Set([2, 3]));
});
