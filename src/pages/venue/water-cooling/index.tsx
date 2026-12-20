import {
  type CSSProperties,
  lazy,
  memo,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Result, Spin } from "antd";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Gauge,
  Maximize,
  Monitor,
  Moon,
  RefreshCw,
  Sun,
  Thermometer,
  Waves,
  X,
} from "lucide-react";
import { type Alarm, type Rule, type Sensor, sensors } from "./api";
import { type Clock, useSnapshot } from "./clock";
import { CoolingLoading } from "./CoolingLoading";
import { Diagram as DiagramArt } from "./Diagram";
import { ageAt, ago, diff, notify, num, stamp, type State } from "./model";
import { coolingLink, coolingSection, coolingSections, type CoolingTab } from "./navigation";
import { Spark } from "./Spark";
import { useCoolingTheme } from "./theme";
import { useCoolingQueries } from "./useCoolingQueries";
import { ROUTE_PATHS } from "@/constants/common";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import useAuthRedirect from "@/hooks/useAuthRedirect";
import { useSettingsStore } from "@/stores";

import "./cooling.css";

import { t } from "@/locales";

const loadTrend = () => import("./Trend");
const Trend = lazy(loadTrend);
const Diagram = memo(DiagramArt);

function BackToOperations() {
  const { state } = useLocation();
  const from = state?.coolingReturnTo;
  const path = typeof from === "string" && /^\/[^/\\]/.test(from) ? from : ROUTE_PATHS.landing;
  return (
    <Link className="wc-return" to={path} replace>
      <ArrowLeft size={16} />
      {t("返回运营系统")}
    </Link>
  );
}

export default function WaterCoolingPage() {
  useAuthRedirect();
  const { organization, isPending, error, allows } = useOrganizationPermissions();
  const [accessLost, setAccessLost] = useState(false);
  useEffect(() => {
    const user = localStorage.getItem("user_id");
    const changed = () => {
      if (localStorage.getItem("user_id") !== user) setAccessLost(true);
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  if (accessLost)
    return <Result status="403" title="登录或权限已变更，请重新进入水冷监控" extra={<BackToOperations />} />;
  if (organization !== "LN")
    return (
      <Result
        status="403"
        title="水冷监控仅开放给 LN 组织"
        subTitle="请在运营系统顶部切换至 LN。"
        extra={<BackToOperations />}
      />
    );
  if (isPending) return <CoolingLoading />;
  if (error || !allows("venue-environment:read"))
    return <Result status="403" title="需要 LN 场地环境查看权限" extra={<BackToOperations />} />;
  return <CoolingDashboard onAccessLost={setAccessLost} />;
}

type Detail = { rule: string } | { sensor: Sensor } | { alarm: Alarm };
function Status({ children }: { children: string }) {
  const tone = ["正常", "采样良好", "心跳正常", "未激活", "已发送", "恢复"].includes(children)
    ? "ok"
    : ["停机级", "已激活", "上次已激活", "传感器故障", "失败", "触发", "告警中", "通信异常"].includes(
          children,
        )
      ? "bad"
      : ["未知", "暂无采样", "无读数", "未收到心跳", "状态未知", "—"].includes(children)
        ? "muted"
        : "warn";
  return <span className={"wc-tag wc-" + tone}>{children}</span>;
}
const level = (r: Rule | Alarm) => <Status>{r.requires_shutdown ? "停机级" : "普通"}</Status>;
type Pairs = [string, ReactNode][];
function Items({ fields }: { fields: Pairs }) {
  return (
    <dl>
      {fields.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
function Age({ clock, at }: { clock: Clock; at?: string | null }) {
  const now = useSyncExternalStore(clock.subscribe, clock.now);
  return <>{ago(ageAt(now, at))}</>;
}
function ServerTime({ clock }: { clock: Clock }) {
  const now = useSyncExternalStore(clock.subscribe, clock.now);
  return <span>本地时间 {stamp(now, "YYYY-MM-DD HH:mm:ss")}</span>;
}

function Health({
  state: s,
  clock,
  compact = false,
  more,
}: {
  state: State;
  clock: Clock;
  compact?: boolean;
  more?: () => void;
}) {
  const { c, d, heartbeat, quality, known } = s;
  const sync = d.sync;
  const cycle = d.sample_interval_seconds > 0 ? d.sample_interval_seconds + " 秒" : "—";
  if (compact)
    return (
      <section className="wc-panel wc-health">
        <div className="wc-title">
          <h3>采集与同步</h3>
          <button onClick={more}>
            查看详情
            <ChevronRight size={14} />
          </button>
        </div>
        <Items
          fields={[
            ["采样距今", <Age clock={clock} at={c?.sample_time} />],
            ["最近心跳", stamp(sync.last_heartbeat_at, "HH:mm:ss")],
            ["采样周期", cycle],
            ["快照入库时间", stamp(sync.last_realtime_at, "HH:mm:ss")],
          ]}
        />
        <div className="wc-foot">
          <Status>{heartbeat}</Status>
          <span>最近采集成功 {stamp(c?.last_success_time)}</span>
        </div>
      </section>
    );
  const groups: [string, ReactNode, Pairs][] = [
    [
      "PLC 采集",
      <Status>{quality}</Status>,
      [
        ["设备名称", d.device_name],
        ["设备 ID", d.device_id],
        ["采样周期", cycle],
        ["最近采样", stamp(c?.sample_time)],
        ["采样距今", <Age clock={clock} at={c?.sample_time} />],
        ["最近成功", stamp(c?.last_success_time)],
      ],
    ],
    [
      "现场心跳",
      <Status>{heartbeat}</Status>,
      [
        ["最近心跳", stamp(sync.last_heartbeat_at)],
        ["心跳距今", <Age clock={clock} at={sync.last_heartbeat_at} />],
        ["采集端版本", sync.monitor_version || "—"],
        ["查询时间", stamp(d.server_time)],
      ],
    ],
    [
      "数据上报",
      null,
      [
        ["快照入库时间", stamp(sync.last_realtime_at)],
        ["快照入库距今", <Age clock={clock} at={sync.last_realtime_at} />],
        ["最近历史批次入库", stamp(sync.last_history_at)],
        ["历史最新采样", stamp(sync.last_history_sample_time)],
      ],
    ],
    [
      "告警同步",
      "独立上报",
      [
        ["最近同步", stamp(sync.last_alarm_sync_at)],
        ["已同步点位", known.length + " / " + d.points.length],
        ["活动告警", s.countLabel()],
        ["其中停机级", s.countLabel(true)],
      ],
    ],
  ];
  return (
    <div className="wc-grid">
      {groups.map(([title, extra, fields]) => (
        <section className="wc-panel" key={title}>
          <div className="wc-title">
            <h3>{title}</h3>
            {extra}
          </div>
          <Items fields={fields} />
        </section>
      ))}
    </div>
  );
}

function Rules({ state: s, rules, open }: { state: State; rules: Rule[]; open: (d: Detail) => void }) {
  return (
    <div className="wc-scroll">
      <table>
        <thead>
          <tr>
            {["告警名称", "最近状态", "PLC 原始位", "级别", "连续计数 / 触发次数", "状态采样时间"].map(
              (t) => (
                <th key={t}>{t}</th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rules.map((r) => (
            <tr key={r.code} onClick={() => open({ rule: r.code })}>
              <td>
                <button>{r.name}</button>
              </td>
              <td>
                <Status>{s.status(r)}</Status>
              </td>
              <td>{!s.good || r.raw === null ? "—" : Number(r.raw)}</td>
              <td>{level(r)}</td>
              <td>
                {r.streak ?? "—"} / {r.threshold}
              </td>
              <td>{stamp(r.sample_time)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rules.length && (
        <div className="wc-empty">{s.complete ? "暂无匹配的告警" : "告警状态不完整，暂无法确认"}</div>
      )}
    </div>
  );
}

function CachedNotice({ title, at }: { title: string; at: string }) {
  return (
    <div className="wc-cached" role="status">
      {title}刷新失败，显示上次成功查询的数据 · {at}
    </div>
  );
}

export function CoolingDashboard({ onAccessLost }: { onAccessLost: (lost: boolean) => void }) {
  const { mode: colorMode, preference, choose } = useCoolingTheme();
  const primary = useSettingsStore((s) => s.colorPrimary);
  const themeStyle = { "--ops-primary": primary } as CSSProperties;
  const ThemeIcon = preference === "operations" ? Monitor : colorMode === "dark" ? Moon : Sun;
  const root = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<Detail>();
  const location = useLocation();
  const navigate = useNavigate();
  const section = coolingSection(location.search);
  const tab = section.key;
  const [group, setGroup] = useState(0),
    [hours, setHours] = useState(1);
  const [alarmMode, setMode] = useState(0),
    [alarmSeverity, setSeverity] = useState(""),
    [cursors, setCursors] = useState<string[]>([]);
  const [scope, setScope] = useState(""),
    [search, setSearch] = useState("");
  const [historyUntil, setUntil] = useState<string>(),
    [historyFocus, setFocus] = useState<Alarm>();
  // The overview always queries the latest records, independent of the active filters.
  const mode = tab === "alarms" ? alarmMode : 0;
  const severity = tab === "alarms" ? alarmSeverity : "";
  const until = tab === "trends" ? historyUntil : undefined;
  const focus = tab === "trends" ? historyFocus : undefined;
  const showTrend = tab === "overview" || tab === "trends";
  useEffect(() => {
    // Fetch chart code concurrently with the first snapshot for chart views.
    if (showTrend) void loadTrend().catch(() => undefined);
  }, [showTrend]);
  const showEvents = tab === "overview" || (tab === "alarms" && mode !== 1);
  const before = tab === "alarms" ? cursors[cursors.length - 1] : undefined;
  const filter = mode === 2 ? "recovered" : mode === 3 ? "failed" : undefined;
  const { overview, trends, alarms, busy, refresh, denied } = useCoolingQueries({
    showTrend,
    showEvents,
    hours,
    until,
    before,
    filter,
    severity,
    limit: tab === "overview" ? 4 : 20,
  });
  const { state: s, clock } = useSnapshot(overview.data, overview.dataUpdatedAt, overview.cached);
  useEffect(() => {
    if (denied) onAccessLost(true);
  }, [denied, onAccessLost]);
  const changeHours = useCallback(
    (n: number) => {
      setHours(n);
      if (focus) {
        setFocus(undefined);
        setUntil(undefined);
      }
    },
    [focus],
  );
  function go(next: CoolingTab) {
    dialog.current?.close();
    setDetail(undefined);
    root.current?.scrollTo({ top: 0 });
    navigate(coolingLink(next), { state: location.state, replace: true });
    if (next === "alarms") {
      setMode(0);
      setSeverity("");
      setCursors([]);
    } else if (next === "points") {
      setScope("");
      setSearch("");
    } else if (next === "trends") {
      setUntil(undefined);
      setFocus(undefined);
    }
  }
  function open(d: Detail) {
    setDetail(d);
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  const full = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await root.current?.requestFullscreen();
  };

  const toolbar = (
    <header className="wc-toolbar">
      <div className="wc-brand">
        <svg viewBox="0 0 40 42" fill="none" aria-hidden="true" width="34" height="36">
          <path fill="var(--logo-top)" d="M20 1 37 11 30 15 20 9 10 15V24L3 28V11Z" />
          <path fill="var(--logo-bottom)" d="M37 14V31L20 41 3 31 10 27 20 33 30 27V18Z" />
          <path fill="var(--logo-drop)" d="M20 13c-1 3-6 7-6 10a6 6 0 1 0 12 0c0-3-5-7-6-10Z" />
        </svg>
        <span>
          Flow<span>Keeper</span>
        </span>
      </div>
      <nav aria-label="水冷监控">
        {coolingSections.map(({ key, title, icon: Icon }) => (
          <button key={key} aria-pressed={tab === key} onClick={() => go(key)}>
            <Icon size={16} />
            {t(title, { context: "nav" })}
          </button>
        ))}
      </nav>
      <div className="wc-tools">
        <label className="wc-theme" title="水冷监控主题">
          <ThemeIcon size={15} aria-hidden="true" />
          <select aria-label="水冷监控主题" value={preference} onChange={(e) => choose(e.target.value)}>
            <option value="operations">跟随运营系统</option>
            <option value="light">{t("浅色模式")}</option>
            <option value="dark">{t("深色模式")}</option>
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>
        <button aria-label="刷新数据" disabled={busy} onClick={refresh} className={busy ? "wc-busy" : ""}>
          <RefreshCw size={16} />
        </button>
        {document.fullscreenEnabled && (
          <button aria-label="切换全屏" onClick={() => void full()}>
            <Maximize size={16} />
          </button>
        )}
        <BackToOperations />
      </div>
    </header>
  );
  if (denied) return null;
  if (!s)
    return (
      <div className="ln-cooling" data-mode={colorMode} style={themeStyle} ref={root}>
        {toolbar}
        <div className="wc-empty" role="status">
          {overview.error ? (
            <>
              <span>水冷数据暂不可用 {overview.error.message}</span>
              <button onClick={refresh}>重新获取</button>
            </>
          ) : (
            <>
              <Spin />
              正在读取 LN 水冷数据…
            </>
          )}
        </div>
      </div>
    );
  const { d, c, active, good, reading, byCode } = s;
  const emergency = good ? byCode.get("b_cabinet_emergency_stop")?.raw : null;
  const pump = good ? c?.main_pump_alarm_code : null;
  const readings = sensors.map(reading);
  const values = readings.map((r) => r.value);
  const trendData = trends.data;
  const chart = (
    <Suspense
      fallback={
        <section className="wc-panel wc-empty wc-chart-loading" role="status">
          正在加载趋势图…
        </section>
      }
    >
      <Trend
        key={focus?.id ?? until ?? "latest"}
        mode={colorMode}
        data={trendData}
        hours={hours}
        setHours={changeHours}
        group={group}
        setGroup={setGroup}
        history={tab === "trends"}
        error={trends.error?.message}
        cachedAt={trends.cached ? trends.lastUpdate : undefined}
        focus={focus}
      />
    </Suspense>
  );
  const nextBefore = alarms.data?.next_before;
  const eventRows = alarms.data?.events ?? [];
  const eventTable = !eventRows.length ? (
    <div className="wc-empty">
      {alarms.cached
        ? "上次查询无匹配事件"
        : (alarms.error?.message ?? (alarms.isPending ? "正在读取事件…" : "暂无匹配的事件"))}
    </div>
  ) : (
    <div className="wc-scroll">
      <table>
        <thead>
          <tr>
            <th>发生时间</th>
            <th>告警名称</th>
            <th>事件</th>
            <th>最近状态</th>
            {tab !== "overview" && (
              <>
                <th>级别</th>
                <th>通知通道</th>
              </>
            )}
            <th>通知</th>
          </tr>
        </thead>
        <tbody>
          {eventRows.map((e) => (
            <tr key={e.id} onClick={() => open({ alarm: e })}>
              <td>{stamp(e.sample_time)}</td>
              <td>
                <button>{e.alarm_name}</button>
              </td>
              <td>
                <Status>{e.event_type === "active" ? "触发" : "恢复"}</Status>
              </td>
              <td>
                <Status>{s.status(byCode.get(e.alarm_code))}</Status>
              </td>
              {tab !== "overview" && (
                <>
                  <td>{level(e)}</td>
                  <td>{e.notify_channels || "—"}</td>
                </>
              )}
              <td>{notify[e.notify_status] ?? "未知"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  const events = (
    <>
      {alarms.cached && <CachedNotice title="告警事件" at={alarms.lastUpdate} />}
      {eventTable}
    </>
  );
  const urgent = active.find((r) => r.requires_shutdown);
  const severityMatch = (r: Rule) => !severity || r.requires_shutdown === (severity === "shutdown");
  const historyFor = (sensor: Sensor) => {
    go("trends");
    setGroup(Math.floor(sensors.indexOf(sensor) / 2));
  };
  const fields: Pairs = [
    ["供回温差", diff(values[1], values[0], 2)],
    ["供回压差", diff(values[2], values[3], 4)],
    ["主泵报警码", pump ?? "—"],
    ["B 柜急停", emergency == null ? "未知" : emergency ? "已触发" : "未触发"],
  ];
  function details(info: Detail) {
    if (!s) return null;
    if ("sensor" in info) {
      const sensor = info.sensor,
        meta = reading(sensor);
      return (
        <>
          <h3>
            {sensor[1]} · {sensor[2]}
          </h3>
          <Items
            fields={[
              [s.cached ? "上次原值" : "当前原值", meta.value ?? "—"],
              ["采样时间", stamp(c?.sample_time)],
              ["测点状态", <Status>{meta.label}</Status>],
            ]}
          />
          {meta.rules.map((p) => (
            <button className="wc-related" key={p.code} onClick={() => open({ rule: p.code })}>
              {p.name}
              <ChevronRight size={14} />
            </button>
          ))}
          <button className="wc-action" onClick={() => historyFor(sensor)}>
            查看历史趋势
          </button>
        </>
      );
    }
    if ("rule" in info) {
      const p = byCode.get(info.rule);
      return p ? (
        <>
          <h3>{p.name}</h3>
          <Items
            fields={[
              ["编码", p.code],
              ["最近同步状态", <Status>{s.status(p)}</Status>],
              ["状态采样时间", stamp(p.sample_time)],
              ["级别", level(p)],
              ["连续计数", p.streak],
              [
                "触发条件",
                "连续 " + p.threshold + " 次" + (p.code === "plc_offline" ? "通信异常" : "有效采样为 1"),
              ],
            ]}
          />
          <p>{p.description}</p>
        </>
      ) : null;
    }
    const e = info.alarm,
      r = byCode.get(e.alarm_code);
    return (
      <>
        <h3>{e.alarm_name}</h3>
        <Items
          fields={[
            ["事件时间", stamp(e.sample_time, "YYYY-MM-DD HH:mm:ss")],
            ["事件类型", e.event_type === "active" ? "触发" : "恢复"],
            ["级别", level(e)],
            ["最近状态", <Status>{s.status(r)}</Status>],
            ["状态采样时间", stamp(r?.sample_time)],
            ["通知通道", e.notify_channels || "—"],
            ["投递结果", notify[e.notify_status] ?? "未知"],
          ]}
        />
        {e.requires_shutdown && <p>停机级表示要求停机。通知记录无法确认设备执行结果。</p>}
        <div className="wc-tools">
          {r && <button onClick={() => open({ rule: r.code })}>查看规则</button>}
          <button
            className="wc-action"
            onClick={() => {
              go("trends");
              setHours(1);
              setGroup(e.alarm_code.startsWith("pt") ? 1 : e.alarm_code.startsWith("ft") ? 2 : 0);
              setFocus(e);
              setUntil(
                new Date(
                  Math.min(Date.parse(e.sample_time) + 600000, Date.parse(d.server_time)),
                ).toISOString(),
              );
            }}
          >
            定位到趋势图
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="ln-cooling" data-mode={colorMode} style={themeStyle} ref={root}>
      {toolbar}
      <div className="wc-lead">
        <h2>{tab === "overview" ? "水冷监控总览" : t(section.title, { context: "nav" })}</h2>
        <span>LN / {d.device_name}</span>
        <Status>{s.quality}</Status>
        <button
          className="wc-count"
          onClick={() => {
            go("alarms");
            setMode(1);
          }}
        >
          活动告警 <b className={s.complete ? undefined : "wc-warn"}>{s.countLabel()}</b>
        </button>
        <small>采样于 {stamp(c?.sample_time)} · 约每 10 秒查询</small>
      </div>
      {s.cached && (
        <p className="wc-alert" role="alert">
          快照刷新失败 · 上次查询 {stamp(d.server_time)} · 读数和告警状态仅供回看，实时动画已暂停
        </p>
      )}
      {!good && !s.cached && (
        <p className="wc-alert">当前读数不可用，最近采集成功于 {stamp(c?.last_success_time)}</p>
      )}
      {s.heartbeat !== "心跳正常" && (
        <p className="wc-alert">
          {s.heartbeat} 最近心跳 {stamp(d.sync.last_heartbeat_at)}
        </p>
      )}
      {urgent && tab === "overview" && (
        <button className="wc-alert" onClick={() => open({ rule: urgent.code })}>
          {s.status(urgent) === "已激活" ? "停机级告警" : "上次已同步的停机级告警，当前状态待确认"} ·{" "}
          {urgent.name} · 状态采样于 {stamp(urgent.sample_time)}
        </button>
      )}
      {tab === "overview" && (
        <>
          <div className="wc-metrics">
            {sensors.map((sensor, i) => {
              const [, id, title, p, color] = sensor,
                Icon = i === 4 ? Waves : i >= 2 ? Gauge : Thermometer;
              const { value, label } = readings[i];
              return (
                <button key={id} className="wc-panel wc-metric" onClick={() => open({ sensor })}>
                  <div>
                    <Icon size={18} color={`var(${color})`} />
                    {title}
                    <code>{id}</code>
                  </div>
                  <strong>{num(value, p)}</strong>
                  <Status>{label}</Status>
                  {value != null && <Spark sensor={sensor} series={trendData} />}
                </button>
              );
            })}
          </div>
          <div className="wc-split">
            <section className="wc-panel wc-system">
              <div className="wc-title">
                <h3>水冷循环示意图</h3>
                <span>
                  <i />
                  供液 <i />
                  回液
                </span>
                <button onClick={() => go("points")}>
                  查看点位
                  <ChevronRight size={14} />
                </button>
              </div>
              <div className={"wc-art" + (!good || emergency || !values[4] ? " paused" : "")}>
                <Diagram
                  supply={num(values[0], 2)}
                  back={num(values[1], 2)}
                  offline={!!byCode.get("vfg2_comm_offline")?.active}
                />
              </div>
              <Items fields={fields} />
            </section>
            {chart}
          </div>
          <div className="wc-split">
            <section className="wc-panel">
              <div className="wc-title">
                <h3>最近告警事件</h3>
                <button onClick={() => go("alarms")}>
                  全部事件
                  <ChevronRight size={14} />
                </button>
              </div>
              {events}
            </section>
            <Health state={s} clock={clock} compact more={() => go("sync")} />
          </div>
        </>
      )}
      {tab === "points" && (
        <>
          <section className="wc-panel">
            <div className="wc-title">
              <h3>实时测点</h3>
              <small>PLC 采样 · {stamp(c?.sample_time)}</small>
            </div>
            <div className="wc-scroll">
              <table>
                <thead>
                  <tr>
                    <th>点位</th>
                    <th>名称</th>
                    <th>{s.cached ? "上次原值" : "当前原值"}</th>
                    <th>测点状态</th>
                  </tr>
                </thead>
                <tbody>
                  {sensors.map((sensor, i) => {
                    const meta = readings[i];
                    return (
                      <tr key={sensor[1]} onClick={() => open({ sensor })}>
                        <td>{sensor[1]}</td>
                        <td>
                          <button>{sensor[2]}</button>
                        </td>
                        <td>{meta.value ?? "—"}</td>
                        <td>
                          <Status>{meta.label}</Status>
                        </td>
                      </tr>
                    );
                  })}
                  <tr>
                    <td>VW7180</td>
                    <td>主泵报警码</td>
                    <td>{pump ?? "—"}</td>
                    <td>仅采集</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section className="wc-panel">
            <div className="wc-title">
              <h3>告警点位 · {d.points.length}</h3>
              <select value={scope} aria-label="点位范围" onChange={(e) => setScope(e.target.value)}>
                <option value="">全部点位</option>
                <option value="active">已激活</option>
                <option value="shutdown">停机级</option>
                <option value="warning">普通</option>
              </select>
              <input
                type="search"
                aria-label="搜索告警"
                placeholder="搜索名称或编码"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Rules
              state={s}
              open={open}
              rules={d.points.filter(
                (r) =>
                  (!scope ||
                    (scope === "active" ? r.active : r.requires_shutdown === (scope === "shutdown"))) &&
                  (r.name + " " + r.code).toLowerCase().includes(search.trim().toLowerCase()),
              )}
            />
            <div className="wc-foot">
              原始位取自最近的 PLC 快照。告警状态单独同步，PLC 离线由通信质量判定。
            </div>
          </section>
        </>
      )}
      {tab === "alarms" && (
        <section className="wc-panel">
          <div className="wc-title">
            <div className="wc-switch">
              {["全部事件", "活动告警", "恢复记录", "通知失败"].map((n, i) => (
                <button
                  key={n}
                  aria-pressed={mode === i}
                  onClick={() => {
                    setMode(i);
                    setCursors([]);
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
            <select
              value={severity}
              aria-label="告警级别"
              onChange={(e) => {
                setSeverity(e.target.value);
                setCursors([]);
              }}
            >
              <option value="">全部级别</option>
              <option value="shutdown">停机级</option>
              <option value="warning">普通</option>
            </select>
          </div>
          {mode === 1 ? <Rules state={s} open={open} rules={active.filter(severityMatch)} /> : events}
          <div className="wc-foot">
            <span>历史事件按发生时间排列，活动告警取自最近同步的点位状态。</span>
            {mode !== 1 && (
              <div className="wc-tools">
                {before && <button onClick={() => setCursors(cursors.slice(0, -1))}>上一页</button>}
                {!alarms.error && nextBefore && (
                  <button onClick={() => setCursors([...cursors, nextBefore])}>下一页</button>
                )}
              </div>
            )}
          </div>
        </section>
      )}
      {tab === "trends" && (
        <>
          <div className="wc-timebar">
            {focus ? (
              <div className="wc-event">
                <Status>{focus.event_type === "active" ? "触发" : "恢复"}</Status>
                <strong>{focus.alarm_name}</strong>
                <span>{stamp(focus.sample_time)}</span>
                <span>
                  最近状态 <Status>{s.status(byCode.get(focus.alarm_code))}</Status>
                </span>
                {!focus.alarm_code.startsWith(["tt", "pt", "ft"][group]) && (
                  <span>同期{["温度", "压力", "流量"][group]}仅供参考</span>
                )}
              </div>
            ) : (
              <span>
                {trendData ? stamp(trendData.rows[0]?.time) + " — " + stamp(trendData.until) : "历史查询"}
              </span>
            )}
            <div className="wc-tools">
              <button
                disabled={!trendData}
                onClick={() => {
                  if (trendData) {
                    setFocus(undefined);
                    setUntil(new Date(Date.parse(trendData.until) - hours * 3600000).toISOString());
                  }
                }}
              >
                前移 {hours} 小时
              </button>
              {until && (
                <button
                  onClick={() => {
                    setUntil(undefined);
                    setFocus(undefined);
                  }}
                >
                  返回最新
                </button>
              )}
            </div>
          </div>
          {chart}
        </>
      )}
      {tab === "sync" && <Health state={s} clock={clock} />}
      <div className="wc-bottom">
        <span>PLC 原值 · 工程单位待现场确认</span>
        <ServerTime clock={clock} />
      </div>
      <dialog ref={dialog} aria-label="水冷详情" onClose={() => setDetail(undefined)}>
        <button className="wc-close" aria-label="关闭" onClick={() => dialog.current?.close()}>
          <X size={18} />
        </button>
        {detail && details(detail)}
      </dialog>
    </div>
  );
}
