// 兼容升级前保存的日报快照。新报表以服务端按日期还原的比率分母为准，0 也是有效值。
type DailyMachines = {
  totalMachines: number;
  rateMachines?: number;
  rateMachinesT2?: number;
  totalFailuresRate?: number;
  totalFailuresRateT2?: number;
  pendingRepairRate?: number;
  pendingRepairRateT2?: number;
  totalFailuresT1: number;
  totalFailuresT2: number;
  pendingRepair: number | string;
  pendingRepairT2: number;
};

export function machineRate(count: number, base: number) {
  return Number.isFinite(count) && base > 0 ? Math.round(((100 * count) / base) * 100) / 100 : 0;
}

export function dailyRates(row: DailyMachines, previous: boolean) {
  const base = (previous ? row.rateMachinesT2 : row.rateMachines) ?? row.totalMachines;
  return {
    failure:
      (previous ? row.totalFailuresRateT2 : row.totalFailuresRate) ??
      machineRate(previous ? row.totalFailuresT2 : row.totalFailuresT1, base),
    pending:
      (previous ? row.pendingRepairRateT2 : row.pendingRepairRate) ??
      machineRate(previous ? row.pendingRepairT2 : Number(row.pendingRepair), base),
  };
}

export function rackHashrate(row: {
  rateMachines?: number;
  totalMachines: number;
  onRackHashRate?: number;
  theoreticalPower: number;
  totalFailures: number;
  impactMachine: number;
}) {
  if (row.onRackHashRate != null) return row.onRackHashRate;
  const base = row.rateMachines ?? row.totalMachines;
  return base > 0
    ? (Math.max(0, base - row.totalFailures - row.impactMachine) * row.theoreticalPower) / base
    : 0;
}
