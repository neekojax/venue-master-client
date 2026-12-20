import dayjs from "dayjs";
import type { Bucket, Overview, Rule, Sensor, Trends } from "./api";

export const stamp = (s?: string | number | null, format = "MM-DD HH:mm:ss") =>
  s == null ? "—" : dayjs(s).format(format);
export const num = (v: number | null | undefined, precision: number) =>
  v == null || !Number.isFinite(v) ? "—" : v.toFixed(precision);
export const diff = (a: number | null, b: number | null, p: number) =>
  a == null || b == null ? "—" : num(a - b, p);
export const ago = (age: number | null) =>
  age === null
    ? "—"
    : age < 0
      ? "时钟偏差"
      : age < 60
        ? age + " 秒"
        : age < 3600
          ? Math.floor(age / 60) + " 分 " + (age % 60) + " 秒"
          : Math.floor(age / 3600) + " 小时";
export const notify: Record<string, string> = {
  sent: "已发送",
  failed: "失败",
  partial_failed: "部分失败",
  queued: "排队中",
  skipped: "已跳过",
  pending: "待发送",
};
const qualities: Record<string, string> = {
  good: "采样良好",
  comm_error: "通信异常",
  parse_error: "解析异常",
  stale: "采样过期",
  missing: "暂无采样",
};

// LN reports in 10 s batches. Aim just after the next expected commit instead
// of letting the request duration move each poll later in the batch cycle.
export function nextOverviewDelay(data?: Overview) {
  const period = 10_000;
  const last = data?.sync.last_realtime_at;
  if (!data || !last) return period;
  const sinceCommit = Date.parse(data.server_time) - Date.parse(last);
  // Don't accelerate polling during an outage or when the clocks disagree.
  if (!Number.isFinite(sinceCommit) || sinceCommit < 0 || sinceCommit > period + 500) return period;
  return Math.max(2_000, Math.min(period, period + 500 - sinceCommit));
}

export function ageAt(now: number, at?: string | null) {
  const time = at ? Date.parse(at) : NaN;
  return Number.isFinite(time) ? Math.round((now - time) / 1000) : null;
}

export function sampleQuality(d: Overview | undefined, now: number) {
  const lag = ageAt(now, d?.current?.sample_time);
  return !d?.current || lag === null ? "missing" : lag > 30 || lag < -10 ? "stale" : d.current.quality;
}

export function heartbeatState(d: Overview | undefined, now: number) {
  const beat = ageAt(now, d?.sync.last_heartbeat_at);
  return beat === null ? "未收到心跳" : beat > 90 ? "心跳超时" : beat < -10 ? "时钟偏差" : "心跳正常";
}

export function interpret(d: Overview, quality: string, heartbeat: string, cached: boolean) {
  const c = d.current;
  const good = !cached && quality === "good";
  const active = d.points.filter((p) => p.active === true);
  const known = d.points.filter((p) => typeof p.active === "boolean");
  const unknown = d.points.length - known.length;
  function countLabel(shutdownOnly = false) {
    const count = shutdownOnly ? active.filter((p) => p.requires_shutdown).length : active.length;
    const missing = shutdownOnly
      ? d.points.filter((p) => p.requires_shutdown && p.active == null).length
      : unknown;
    if (!d.points.length) return "未知";
    if (!good) return "上次已知 " + count + (missing ? " · " + missing + " 项未知" : "");
    return missing ? "已知 " + count + " · " + missing + " 项未知" : String(count);
  }
  const byCode = new Map(d.points.map((p) => [p.code, p]));
  const status = (p?: Rule) => {
    if (!p || typeof p.active !== "boolean") return "未知";
    if (!good && !(p.code === "plc_offline" && quality === "comm_error" && !cached))
      return p.active ? "上次已激活" : "当前未知";
    if (p.active) return "已激活";
    return p.streak && p.streak < p.threshold ? "确认中" : "未激活";
  };
  const reading = ([field, id]: Sensor) => {
    const rules = d.points.filter((p) => p.code.startsWith(id.toLowerCase() + "_"));
    const fault = rules.find((p) => p.code.endsWith("_sensor_fault"));
    const invalid = fault?.raw || fault?.active;
    const alert = rules.find((p) => p.active && p.requires_shutdown) || rules.find((p) => p.active);
    const value = (good || (cached && c?.quality === "good")) && !invalid ? (c?.[field] ?? null) : null;
    const label = cached
      ? value != null
        ? "上次读数"
        : "无读数"
      : !good
        ? (qualities[quality] ?? "未知")
        : invalid
          ? "传感器故障"
          : value == null
            ? "无读数"
            : alert
              ? "告警中"
              : rules.some((p) => status(p) === "确认中")
                ? "确认中"
                : rules.some((p) => p.raw)
                  ? "原始位触发"
                  : !rules.length || rules.some((p) => p.active == null)
                    ? "状态未知"
                    : "正常";
    return { value, label, rules };
  };
  return {
    d,
    c,
    good,
    cached,
    countLabel,
    complete: good && known.length > 0 && !unknown,
    quality: cached ? "快照未更新" : (qualities[quality] ?? "状态未知"),
    active,
    known,
    byCode,
    status,
    reading,
    heartbeat,
  };
}
export type State = ReturnType<typeof interpret>;

// Keep absent intervals separate from bad samples. The first and last buckets can be partial.
export function series(data: Trends, live = true) {
  const step = data.step_seconds;
  const start = Date.parse(data.start) / 1000,
    end = Date.parse(data.until) / 1000;
  if (
    ![10, 60].includes(step) ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end < start ||
    end - start > 86460
  )
    throw new Error("趋势时间范围无效");
  const buckets = new Map(data.buckets.map((b) => [b.unix_time, b]));
  const rows: { time: number; bucket?: Bucket; note?: string }[] = [];
  const latest = data.buckets.reduce((last, b) => Math.max(last, b.unix_time), -Infinity);
  // The API rounds start down to the bucket, while the SQL range starts at
  // until minus a whole number of hours. Leave one upload cycle plus jitter
  // for the live tail. Never treat old holes as a pending upload.
  const partialStart = end % step !== 0;
  let count = 0,
    good = 0,
    gaps = 0;
  for (let t = start; t <= end; t += step) {
    const bucket = buckets.get(t);
    const partialEnd = t + step > end;
    const pending = live && t >= latest && end - (t + step) < 15;
    let note: string | undefined;
    if (partialEnd && live) note = bucket ? "采集中" : "等待上报";
    else if (partialEnd || (t === start && partialStart)) note = "边界段";
    else if (pending) note = bucket ? "待更新" : "等待上报";
    else if (!bucket) note = "缺测";
    rows.push({ time: t * 1000, bucket, note });
    if (bucket) {
      count += bucket.sample_count;
      good += bucket.good_count;
    } else if (note === "缺测") gaps++;
  }
  return { rows, count, good, gaps, step, until: data.until };
}
export type Series = ReturnType<typeof series>;
