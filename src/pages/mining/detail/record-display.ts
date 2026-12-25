import dayjs from "dayjs";

export function displayNumber(value: number | string | null | undefined, minimumFractionDigits = 0) {
  if (value == null || String(value).trim() === "" || !Number.isFinite(Number(value))) return "—";
  return Number(value).toLocaleString("en-US", { minimumFractionDigits, maximumFractionDigits: 10 });
}

// 资产历史用 TH/s 存储，普通算力记录已经是 PH/s。
export function displayHashrate(value: number | string | null | undefined, asset = false) {
  if (value == null || String(value).trim() === "") return "—";
  return displayNumber(asset ? Number(value) / 1000 : value, 2);
}

// 保留接口中的当地时间和时区，避免浏览器按本机时区换日。
export function splitTimestamp(value?: string | null) {
  const text = value?.trim();
  if (!text) return { date: "—", time: "" };
  const parts = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})?$/.exec(text);
  if (!parts) return { date: text, time: "" };
  const [, date, time, offset] = parts;
  const zone = offset === "Z" ? " UTC" : offset ? " UTC" + offset : "";
  return { date, time: time + zone };
}

export function isOpenEnded(value?: string) {
  return !!value && /^9999-12-31(?:[ T]23:59:59(?:\.0+)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value);
}

export function getOverlappingRecordIds(records: { id: number; start_time: string; end_time: string }[]) {
  const ranges = records.flatMap((record) => {
    const start = dayjs(record.start_time);
    if (!start.isValid()) return [];
    const parsedEnd = record.end_time ? dayjs(record.end_time) : null;
    const end = parsedEnd?.isValid() ? parsedEnd.valueOf() : Number.POSITIVE_INFINITY;
    const startValue = start.valueOf();
    return end <= startValue ? [] : [{ id: record.id, start: startValue, end }];
  });
  const overlappingIds = new Set<number>();

  for (let currentIndex = 0; currentIndex < ranges.length; currentIndex += 1) {
    for (let compareIndex = currentIndex + 1; compareIndex < ranges.length; compareIndex += 1) {
      const current = ranges[currentIndex];
      const compared = ranges[compareIndex];
      if (Math.max(current.start, compared.start) < Math.min(current.end, compared.end)) {
        overlappingIds.add(current.id);
        overlappingIds.add(compared.id);
      }
    }
  }

  return overlappingIds;
}
