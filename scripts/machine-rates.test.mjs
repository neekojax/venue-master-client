import assert from "node:assert/strict";
import test from "node:test";
import { dailyRates, machineRate, rackHashrate } from "../src/pages/report/machine-rates.ts";

const site = {
  totalMachines: 475,
  rateMachines: 10000,
  rateMachinesT2: 8000,
  totalFailuresT1: 100,
  totalFailuresT2: 120,
  pendingRepair: 30,
  pendingRepairT2: 16,
  totalFailures: 100,
  theoreticalPower: 100,
  impactMachine: 0,
};

test("daily table and export use the reporting day's full fleet", () => {
  assert.deepEqual(dailyRates(site, false), { failure: 1, pending: 0.3 });
  assert.deepEqual(dailyRates(site, true), { failure: 1.5, pending: 0.2 });
  assert.equal(rackHashrate(site), 99);
  assert.equal(rackHashrate({ ...site, impactMachine: 50.5 }), 98.495);
});

test("server rates, including zero, override fallback calculations", () => {
  const row = { ...site, totalFailuresRate: 0, pendingRepairRate: 0.42, onRackHashRate: 0 };
  assert.deepEqual(dailyRates(row, false), { failure: 0, pending: 0.42 });
  assert.equal(rackHashrate(row), 0);
});

test("old snapshots and zero denominators stay finite", () => {
  assert.equal(dailyRates({ ...site, rateMachines: undefined }, false).failure, 21.05);
  assert.equal(dailyRates({ ...site, rateMachinesT2: 0 }, true).failure, 0);
  assert.equal(rackHashrate({ ...site, rateMachines: 0 }), 0);
  assert.equal(machineRate(20, 0), 0);
});
