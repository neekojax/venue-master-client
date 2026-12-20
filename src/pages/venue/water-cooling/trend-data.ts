import type { Series } from "./model";

// Display transformations only. Keep the source rows for tooltips, point inspection and CSV.
type Sample = number | null;
type Window = { mean: number; low: number; high: number };

export function trendWindow(hours: number, step: number) {
  return hours === 1 ? (step === 10 ? 3 : 5) : hours === 6 ? 10 : 30;
}

// A triangular window, truncated and renormalized at each gap or boundary.
// Never let an old sample influence a new run after a sensor fault or an outage.
export function rollingRange(values: Sample[], step: number, minutes: number): (Window | null)[] {
  const half = Math.floor((minutes * 30) / step);
  return values.map((center, i) => {
    if (center === null) return null;
    let low = center,
      high = center,
      total = center * (half + 1),
      weight = half + 1;
    for (const direction of [-1, 1]) {
      for (let j = 1; j <= half; j++) {
        const v = values[i + direction * j];
        if (v == null) break;
        low = Math.min(low, v);
        high = Math.max(high, v);
        const w = half + 1 - j;
        total += w * v;
        weight += w;
      }
    }
    return { mean: total / weight, low, high };
  });
}

// Select legible wall-clock ticks rather than spacing labels by sample index.
export function tickMinutes(width: number, hours: number) {
  const maxLabels = Math.max(2, Math.floor((width - 50) / 68));
  const target = (hours * 60) / maxLabels;
  return [1, 2, 3, 5, 10, 15, 20, 30, 60, 120, 180, 240, 360, 720].find((n) => n >= target) ?? 720;
}

// Non-minute values must be skipped even for a one-minute interval.
export function minuteTick(time: number) {
  const date = new Date(time);
  return date.getSeconds() === 0 ? date.getHours() * 60 + date.getMinutes() : null;
}

// Keep the actual buckets, including holes. A pinned selection is anchored to
// wall time, so the next refresh cannot move a spike out from under the cursor.
export function tenMinuteSlice(source: Series, pinned?: number) {
  const { rows, step } = source;
  const length = 600 / step;
  const max = rows.length - length;
  if (max <= 0) return null;
  const first = rows[0].time;
  const offset = pinned == null ? max : Math.floor((pinned - first) / (step * 1000));
  // Loading a different history hour should not pin the previous hour's selection.
  const start = offset <= -length ? max : Math.max(0, Math.min(offset, max));
  const visible = rows.slice(start, start + length);
  let good = 0,
    count = 0,
    gaps = 0;
  visible.forEach(({ bucket, note }) => {
    if (bucket) {
      count += bucket.sample_count;
      good += bucket.good_count;
    } else if (note === "缺测") gaps++;
  });
  return {
    start,
    max,
    data: {
      ...source,
      rows: visible,
      good,
      count,
      gaps,
      until: rows[start + length] ? new Date(rows[start + length].time).toISOString() : source.until,
    },
  };
}

export function sparkPaths(values: Sample[], step: number, precision: number) {
  const points = rollingRange(values, step, trendWindow(1, step));
  const valid = points.filter((point): point is Window => point != null);
  if (valid.length < 2) return null;
  const lo = Math.min(...valid.map((p) => p.mean)),
    hi = Math.max(...valid.map((p) => p.mean));
  const mid = (lo + hi) / 2;
  // Do not magnify rounding noise into a full-height trace.
  const span = Math.max((hi - lo) * 1.3, Math.abs(mid) * 0.008, 8 * 10 ** -precision);
  let line = "",
    area = "",
    run = "",
    start = 0,
    end = 0,
    tip = 0;
  function finish() {
    if (!run) return;
    line += run;
    area += run + "L" + end + " 42L" + start + " 42Z";
    run = "";
  }
  points.forEach((point, i) => {
    if (!point) {
      finish();
      return;
    }
    end = +(3 + (112 * i) / (points.length - 1)).toFixed(2);
    tip = +(21 - (34 * (point.mean - mid)) / span).toFixed(2);
    if (!run) start = end;
    run += (run ? "L" : "M") + end + " " + tip;
  });
  finish();
  return { line, area, end, tip };
}
