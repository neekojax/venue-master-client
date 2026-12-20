import { useEffect, useRef } from "react";
import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { AccessLost, query, type Results, TemporaryFailure } from "./api";
import { nextOverviewDelay, type Series, series, stamp } from "./model";

const second = 1000;
const options = {
  gcTime: 120 * second,
  retry: false,
  refetchOnReconnect: true,
  refetchOnWindowFocus: true,
};

function poll(period: number, error: Error | null) {
  if (!error) return period;
  if (!(error instanceof TemporaryFailure)) return false;
  return Math.min(120 * second, Math.max(20 * second, period * 2));
}

function result<T>(q: UseQueryResult<T>) {
  const error = q.error ?? (q.isPaused ? new TemporaryFailure("网络已断开") : null);
  const data = !error || error instanceof TemporaryFailure ? q.data : undefined;
  return {
    data,
    error,
    cached: !!error && !!data,
    lastUpdate: stamp(q.dataUpdatedAt, "MM-DD HH:mm:ss"),
    dataUpdatedAt: q.dataUpdatedAt,
    isPending: q.isPending,
  };
}

type Options = {
  showTrend: boolean;
  showEvents: boolean;
  hours: number;
  until?: string;
  before?: string;
  filter?: string;
  severity: string;
  limit: number;
};

export function useCoolingQueries({
  showTrend,
  showEvents,
  hours,
  until,
  before,
  filter,
  severity,
  limit,
}: Options) {
  const user = localStorage.getItem("user_id");
  const client = useQueryClient();
  // The preview cache belongs to this LN page only, never to a subsequent login.
  useEffect(() => () => client.removeQueries({ queryKey: ["ln-cooling", user] }), [client, user]);
  const overview = useQuery({
    ...options,
    queryKey: ["ln-cooling", user, "overview"],
    queryFn: ({ signal }) => query("overview", signal),
    staleTime: 5 * second,
    refetchInterval: ({ state }) => poll(nextOverviewDelay(state.data), state.error),
  });
  const period = hours === 1 ? 10 * second : 60 * second;
  const trends = useQuery<Series>({
    ...options,
    queryKey: ["ln-cooling", user, "trends", hours, until],
    enabled: showTrend,
    staleTime: until ? options.gcTime : period,
    refetchInterval: ({ state }) => (until && !state.error ? false : poll(period, state.error)),
    queryFn: ({ signal }) => query("trends", signal, { hours, until }).then((raw) => series(raw, !until)),
  });
  // Stagger the first event request. A changed sync timestamp brings updates
  // forward, with a slower periodic check for missed or delayed notifications.
  const synced = overview.data?.sync.last_alarm_sync_at;
  const previous = useRef(synced);
  const alarms = useQuery<Results["alarms"]>({
    ...options,
    queryKey: ["ln-cooling", user, "alarms", before, filter, severity, limit],
    enabled: showEvents && !!overview.data,
    staleTime: before ? options.gcTime : 10 * second,
    refetchInterval: ({ state }) => (before && !state.error ? false : poll(30 * second, state.error)),
    queryFn: ({ signal }) =>
      query("alarms", signal, { filter, severity: severity || undefined, before, limit }),
  });

  useEffect(() => {
    if (previous.current !== undefined && previous.current !== synced && synced) {
      void client.invalidateQueries(
        {
          queryKey: ["ln-cooling", user, "alarms", undefined],
        },
        { cancelRefetch: false },
      );
    }
    previous.current = synced;
  }, [synced, user, client]);
  const busy = overview.isFetching || (showTrend && trends.isFetching) || (showEvents && alarms.isFetching);
  const refresh = () => {
    const request = { cancelRefetch: false };
    void overview.refetch(request);
    if (showEvents && overview.data) void alarms.refetch(request);
    if (showTrend) void trends.refetch(request);
  };
  const denied = [overview.error, trends.error, alarms.error].some((e) => e instanceof AccessLost);
  return {
    overview: result(overview),
    trends: result(trends),
    alarms: result(alarms),
    busy,
    refresh,
    denied,
  };
}
