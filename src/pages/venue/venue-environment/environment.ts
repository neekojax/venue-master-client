import dayjs from "dayjs";

export interface Probe {
  device: string;
  location: string;
  temperature: number | null;
  humidity: number | null;
  dew_point: number | null;
  last_update: string;
  status: string;
}

export interface EnvironmentVenue {
  venue_id: number;
  venue_name: string;
  last_update: string;
  collection: number;
  environments: Probe[];
}

export function hasZeroReadings(probe: Probe) {
  return probe.temperature === 0 && probe.humidity === 0;
}

export function isFault(probe: Probe) {
  return probe.status === "fault" || hasZeroReadings(probe);
}

// The API supplies a location name but no probe type or miner model. Apply the
// air-cooled intake reference only to rack rows and identifiable intake points.
export function usesIntakeReference(location: string) {
  const name = (location ?? "").normalize("NFKC").trim();
  return (
    /^(?:第?[一二三四五六七八九十百零〇两\d]+排|扩建区)(?:[\s_-]*[上下]层)?$/.test(name) ||
    /^(?:矿机|机柜|机架)?(?:进风|进气)口(?:温度|湿度|温湿度)?$/.test(name)
  );
}

export interface ReadingNotice {
  level: "warning" | "critical";
  label: string;
}

export function getReadingNotice(
  metric: "temperature" | "humidity",
  value: number | null,
): ReadingNotice | undefined {
  if (value == null || !Number.isFinite(value)) return;
  if (metric === "temperature") {
    if (value < 0) return { level: "critical", label: "低温" };
    if (value < 5) return { level: "warning", label: "偏冷" };
    if (value > 40) return { level: "critical", label: "高温" };
    if (value > 35) return { level: "warning", label: "偏热" };
  } else {
    if (value < 10) return { level: "critical", label: "过干" };
    if (value > 90) return { level: "critical", label: "过湿" };
    if (value >= 65) return { level: "warning", label: "偏湿" };
  }
}

export function isDelayed(timestamp: string, now: number) {
  return Boolean(timestamp) && now - dayjs(timestamp).valueOf() > 3_600_000;
}

const chineseDigits = "零一二三四五六七八九";

function getRowNumber(name: string) {
  const match = /^(?:第)?(\d+|[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九])排$/.exec(
    name,
  );
  if (!match) return Infinity;
  const number = match[1];
  if (/^\d+$/.test(number)) return Number(number);
  if (!number.includes("十")) return chineseDigits.indexOf(number);
  const [tens, ones] = number.split("十");
  return (tens ? chineseDigits.indexOf(tens) : 1) * 10 + (ones ? chineseDigits.indexOf(ones) : 0);
}

export function groupProbesByLocation(probes: Probe[]) {
  const layered = new Map<string, { upper: Probe[]; lower: Probe[] }>();
  const standalone: Probe[][] = [];
  for (const probe of probes) {
    const match = /^(.+?)[\s_-]*([上下])层$/.exec((probe.location ?? "").trim());
    if (!match) {
      standalone.push([probe]);
      continue;
    }
    const [, location, layer] = match;
    const group = layered.get(location) ?? { upper: [], lower: [] };
    group[layer === "上" ? "upper" : "lower"].push(probe);
    layered.set(location, group);
  }
  const rows = [...layered.entries()].sort(
    ([a], [b]) => getRowNumber(a) - getRowNumber(b) || a.localeCompare(b, "zh-CN", { numeric: true }),
  );
  return [...rows.map(([, { upper, lower }]) => [...upper, ...lower]), ...standalone];
}

export function getVenueGroups(venues: EnvironmentVenue[], faultsOnly: boolean) {
  return venues.flatMap((venue) => {
    const faults = venue.environments.filter(isFault);
    const probes = faultsOnly ? faults : venue.environments;
    return probes.length ? [{ venue, probes, faultCount: faults.length }] : [];
  });
}
