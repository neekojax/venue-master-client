import axiosInstance from "@/helper/axiosInstance";

export const sensors = [
  ["tt01_temperature", "TT01", "供液温度", 2, "--tt01"],
  ["tt02_temperature", "TT02", "回液温度", 2, "--tt02"],
  ["pt01_pressure", "PT01", "供液压力", 4, "--pt01"],
  ["pt02_pressure", "PT02", "回液压力", 4, "--pt02"],
  ["ft01_flow", "FT01", "供液流量", 2, "--ft01"],
] as const;
export type Sensor = (typeof sensors)[number];
export type Readings = Record<Sensor[0], number | null>;
export type Rule = {
  code: string;
  name: string;
  description: string;
  requires_shutdown: boolean;
  threshold: number;
  raw: boolean | null;
  active: boolean | null;
  streak: number | null;
  sample_time: string | null;
};
export type Alarm = {
  id: string;
  alarm_code: string;
  alarm_name: string;
  requires_shutdown: boolean;
  event_type: "active" | "recovered";
  sample_time: string;
  notify_status: string;
  notify_channels: string;
};
export type Overview = {
  server_time: string;
  device_id: string;
  device_name: string;
  sample_interval_seconds: number;
  current:
    | (Readings & {
        sample_time: string;
        last_success_time: string | null;
        quality: string;
        main_pump_alarm_code: number | null;
      })
    | null;
  sync: {
    last_heartbeat_at: string | null;
    last_realtime_at: string | null;
    last_history_at: string | null;
    last_history_sample_time: string | null;
    last_alarm_sync_at: string | null;
    monitor_version: string | null;
  };
  points: Rule[];
};
export type Bucket = Readings & { unix_time: number; sample_count: number; good_count: number };
export type Trends = { start: string; until: string; step_seconds: 10 | 60; buckets: Bucket[] };
export type Results = {
  overview: Overview;
  trends: Trends;
  alarms: { events: Alarm[]; next_before?: string };
};

export class TemporaryFailure extends Error {}
export class AccessLost extends Error {}

type Reply<K extends keyof Results> = {
  success: boolean;
  code: number;
  message: string;
  data: Results[K] & { retryable?: boolean };
};

// Reuse the operations login, session renewal and audit chain. Service credentials stay on the server.
export async function query<K extends keyof Results>(
  name: K,
  signal: AbortSignal,
  params?: Record<string, string | number | undefined>,
): Promise<Results[K]> {
  // The shared interceptor unwraps the response body and renews the session.
  // Keep business codes here so permission errors can never become a cached fallback.
  const res = await axiosInstance
    .get<unknown, Reply<K>>("water-cooling/ln/" + name, { params, signal, timeout: 8000 })
    .catch((err) => {
      if (signal.aborted) throw err;
      if (
        [408, 429, 502, 503, 504].includes(err.status) ||
        ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT"].includes(err.code)
      )
        throw new TemporaryFailure("网络连接或查询超时");
      if (err.status === 401 || err.status === 403) throw new AccessLost("登录或权限已失效");
      throw err;
    });
  if (res?.success !== true) {
    if ((res?.code === 1 && res.data?.retryable === true) || res?.code === 300110)
      throw new TemporaryFailure(res.message);
    if ([100100, 100101, 100102, 100103, 200101, 200102, 200103, 200204, 200205].includes(res?.code))
      throw new AccessLost("登录或权限已失效");
    throw new Error(res?.message || "水冷查询失败");
  }
  const data = res.data;
  if (
    !data ||
    (name === "overview" &&
      (!("points" in data) ||
        !Array.isArray(data.points) ||
        !data.sync ||
        !Number.isFinite(Date.parse(data.server_time)))) ||
    (name === "alarms" && (!("events" in data) || !Array.isArray(data.events))) ||
    (name === "trends" && (!("buckets" in data) || !Array.isArray(data.buckets)))
  ) {
    throw new Error("水冷监控响应格式异常");
  }
  return data;
}
