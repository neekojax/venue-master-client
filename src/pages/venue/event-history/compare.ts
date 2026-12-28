import type { EventHistoryItem } from "../api";

// undefined 表示之前没有记录这个字段，null 和空字符串表示已知的空值。
export type HistoryRecord = Omit<EventHistoryItem, "fields"> & {
  fields: { name: string; old: string | null | undefined; new: string | null }[];
};

function comparable(name: string, value: string | null) {
  if (value === null || value === "") return null;
  if (name === "is_sleep") {
    if (value === "true") return "1";
    if (value === "false") return "0";
  }
  if (name === "impact_count" || name === "impact_power_loss" || name === "actual_loss_hashrate") {
    if (value.trim() && Number.isFinite(Number(value))) return Number(value);
  }
  if (name === "start_time" || name === "end_time") {
    return value.replace(/^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(?::00)?$/, "$1 $2");
  }
  return value;
}

export function compareEventHistory(items: readonly EventHistoryItem[], showInitial = false) {
  const previous = new Map<string, string | null>();
  const records: HistoryRecord[] = [];
  let hasInitialValues = false;

  // 接口按时间和记录 ID 倒序返回。正向还原每次提交前的状态，再按原顺序展示。
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    const created = item.action === "create";
    if (created) previous.clear();
    const fields: HistoryRecord["fields"] = [];
    for (const field of item.fields) {
      const { name, new: next } = field;
      // 仅旧快照需要推算。新审计记录的原值优先，未提交的字段沿用上次的值。
      const old = created ? undefined : item.snapshot ? previous.get(name) : field.old;
      previous.set(name, next);
      if (old === undefined) {
        hasInitialValues = true;
        if (!showInitial) continue;
      } else if (comparable(name, old) === comparable(name, next)) {
        continue;
      }
      fields.push({ name, old, new: next });
    }
    if (fields.length) records.push({ ...item, fields });
  }

  return { records: records.reverse(), hasInitialValues };
}
