import { memo, useEffect, useMemo, useRef, useState } from "react";
import { LineChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { Download, ZoomIn, ZoomOut } from "lucide-react";
import { type Alarm, sensors } from "./api";
import { diff, num, type Series, stamp } from "./model";
import { minuteTick, rollingRange, tenMinuteSlice, tickMinutes, trendWindow } from "./trend-data";

echarts.use([GridComponent, TooltipComponent, MarkLineComponent, LineChart, CanvasRenderer]);
const sets = [[sensors[0], sensors[1]], [sensors[2], sensors[3]], [sensors[4]]];

type Props = {
  mode: "light" | "dark";
  data?: Series;
  hours: number;
  setHours: (n: number) => void;
  group: number;
  setGroup: (n: number) => void;
  history: boolean;
  error?: string;
  cachedAt?: string;
  focus?: Alarm;
};
export function Trend({
  mode,
  data: source,
  hours,
  setHours,
  group,
  setGroup,
  history,
  error,
  focus,
  cachedAt,
}: Props) {
  const eventAt = focus?.sample_time;
  const eventLabel = focus?.event_type === "active" ? "触发" : "恢复";
  const root = useRef<HTMLDivElement>(null);
  const instance = useRef<echarts.ECharts | null>(null);
  // When locating an alarm, start with the finest measurements available.
  const [averaged, setAveraged] = useState(!eventAt);
  const [fullHour, setFullHour] = useState(false);
  const [pinned, setPinned] = useState<number>();
  const frame = useRef<number>();
  useEffect(
    () => () => {
      if (frame.current != null) cancelAnimationFrame(frame.current);
    },
    [],
  );
  function slide(time?: number) {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = undefined;
      setPinned(time);
    });
  }
  const focusStart = eventAt ? Date.parse(eventAt) - 5 * 60_000 : undefined;
  const canZoom = !averaged && hours === 1 && source?.step === 10 && source.rows.length > 60;
  const view = useMemo(
    () => (canZoom && !fullHour ? tenMinuteSlice(source, pinned ?? focusStart) : null),
    [canZoom, source, fullHour, pinned, focusStart],
  );
  const data = view?.data ?? source;
  const visibleHours = view ? 10 / 60 : hours;
  const windowTime = view
    ? stamp(view.data.rows[0].time, "HH:mm:ss") + " 至 " + stamp(view.data.until, "HH:mm:ss")
    : undefined;
  const selected = sets[group];
  const minutes = trendWindow(hours, data?.step ?? 10);
  const [one, two] = selected;
  const last = useMemo(() => {
    if (!data) return;
    for (let i = data.rows.length - 1; i >= 0; i--) {
      const r = data.rows[i];
      if (selected.some(([field]) => r.bucket?.[field] != null)) return r;
    }
  }, [data, selected]);
  const empty = !last;
  const flow = useMemo(() => {
    if (two || !data) return;
    let low = Infinity,
      high = -Infinity;
    for (const { bucket } of data.rows) {
      const v = bucket?.[one[0]];
      if (v != null) {
        low = Math.min(low, v);
        high = Math.max(high, v);
      }
    }
    return { low, high };
  }, [one, two, data]);
  useEffect(() => {
    if (!root.current || empty) return;
    const el = root.current;
    const chart = echarts.init(el);
    instance.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(el);
    return () => {
      observer.disconnect();
      chart.dispose();
      instance.current = null;
    };
  }, [empty]);

  useEffect(() => {
    const chart = instance.current;
    if (!chart || empty || !data) return;
    const { rows, step } = data;
    const marker = eventAt ? Math.floor(Date.parse(eventAt) / (1000 * step)) * step * 1000 : 0;
    const markIndex = marker ? rows.findIndex((r) => r.time === marker) : -1;
    // Canvas needs resolved colors. Re-read the local palette when the view changes.
    const styles = getComputedStyle(chart.getDom());
    const colorOf = (name: string) => styles.getPropertyValue(name).trim();
    const label = { color: colorOf("--plot-axis"), fontSize: 11 };
    const lines = selected.map(([field, , name, precision, color]) => {
      const values = rows.map((r) => r.bucket?.[field] ?? null);
      return {
        field,
        name,
        precision,
        color: colorOf(color),
        values,
        range: averaged ? rollingRange(values, step, minutes) : [],
      };
    });
    const timeLabels = rows.map(({ time }) => minuteTick(time));
    const eventColor = colorOf(focus?.event_type === "active" ? "--danger" : "--success");
    const renderStart = performance.now();
    chart.setOption(
      {
        animation: false,
        grid: { top: markIndex >= 0 ? 34 : 17, right: 24, left: 15, bottom: 10, containLabel: true },
        xAxis: {
          type: "category",
          boundaryGap: false,
          data: rows.map((r) => r.time),
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            ...label,
            margin: 12,
            hideOverlap: true,
            interval: (i: number) => {
              const minute = timeLabels[i];
              return minute !== null && minute % tickMinutes(chart.getWidth(), visibleHours) === 0;
            },
            formatter: (v: string) => stamp(Number(v), "HH:mm"),
          },
        },
        yAxis: {
          type: "value",
          scale: true,
          splitNumber: 5,
          axisLabel: label,
          splitLine: { lineStyle: { color: colorOf("--plot-grid"), type: "dashed" } },
        },
        tooltip: {
          trigger: "axis",
          renderMode: "richText",
          confine: true,
          backgroundColor: colorOf("--plot-tip"),
          borderColor: colorOf("--control-line"),
          padding: [9, 12],
          axisPointer: { type: "line", lineStyle: { color: colorOf("--plot-pointer"), type: "dashed" } },
          textStyle: {
            color: colorOf("--ink"),
            fontSize: 12,
            lineHeight: 19,
          },
          formatter: (list: { dataIndex: number; seriesName: string; marker?: string }[]) => {
            const i = list[0]?.dataIndex;
            const row = rows[i];
            if (!row) return "";
            const b = row.bucket;
            return [
              stamp(row.time) + "  ·  " + step + " 秒均值",
              ...lines.flatMap(({ name, values, range, precision }) => {
                const v = range[i];
                const swatch = list.find((item) => item.seriesName === name)?.marker ?? "";
                const current = swatch + "  " + name + "  " + num(values[i], precision);
                return averaged && v
                  ? [
                      current,
                      minutes +
                        " 分钟均线  " +
                        num(v.mean, precision) +
                        "    范围  " +
                        num(v.low, precision) +
                        " – " +
                        num(v.high, precision),
                    ]
                  : [current];
              }),
              [b ? "有效 / 已收  " + b.good_count + " / " + b.sample_count : "", row.note]
                .filter(Boolean)
                .join(" · "),
              ...(i === markIndex && focus
                ? [eventLabel + " · " + focus.alarm_name + "  " + stamp(eventAt, "HH:mm:ss")]
                : []),
            ].join("\n");
          },
        },
        series: lines.flatMap(({ field, name, color, values, range }, i) => {
          // Stack the spread on an invisible lower bound. A null in either layer
          // breaks the band at the same point as the line.
          const band = {
            type: "line",
            stack: field,
            stackStrategy: "all",
            symbol: "none",
            silent: true,
            z: 1,
            lineStyle: { opacity: 0 },
            tooltip: { show: false },
            emphasis: { disabled: true },
            connectNulls: false,
          };
          const bounds = averaged
            ? [
                { ...band, id: field + "-low", data: range.map((r) => r?.low ?? null) },
                {
                  ...band,
                  id: field + "-spread",
                  data: range.map((r) => (r ? r.high - r.low : null)),
                  areaStyle: { color, opacity: 0.13 },
                },
              ]
            : [];
          let end = values.length - 1;
          while (end >= 0 && values[end] === null) end--;
          return [
            ...bounds,
            {
              type: "line",
              id: field,
              name,
              z: 3,
              showSymbol: true,
              symbol: "none",
              showAllSymbol: true,
              // Round the joins between actual bucket values without changing any reading.
              smooth: !averaged && step === 10 ? 0.34 : false,
              connectNulls: false,
              data: values.map((value, j) => {
                if (value == null) return null;
                const y = averaged ? range[j]?.mean : value;
                if (j === end || (values[j - 1] == null && values[j + 1] == null))
                  return { value: y, symbol: "circle", symbolSize: 6 };
                return y;
              }),
              lineStyle: { width: averaged ? 2.15 : view ? 2 : 1.45, color, join: "round", cap: "round" },
              itemStyle: { color, borderColor: colorOf("--panel"), borderWidth: 1 },
              emphasis: { disabled: true },
              markLine: {
                silent: true,
                symbol: "none",
                lineStyle: {
                  color: eventColor,
                  width: 1.5,
                  type: "dashed",
                },
                label: {
                  show: true,
                  position: "end",
                  color: eventColor,
                  backgroundColor: colorOf("--panel"),
                  textBorderWidth: 0,
                  textBorderColor: "transparent",
                  fontWeight: 600,
                  padding: [3, 5],
                  align:
                    markIndex < rows.length / 3
                      ? "left"
                      : markIndex > (rows.length * 2) / 3
                        ? "right"
                        : "center",
                  fontSize: 12,
                  formatter: eventLabel + " · " + stamp(eventAt, "HH:mm:ss"),
                },
                data: markIndex >= 0 && i === 0 ? [{ xAxis: markIndex }] : [],
              },
            },
          ];
        }),
      },
      { replaceMerge: ["series"] },
    );
    if (import.meta.env?.DEV) {
      performance.clearMeasures("LN.waterCooling.setOption");
      performance.measure("LN.waterCooling.setOption", { start: renderStart });
    }
  }, [data, selected, empty, focus, eventLabel, eventAt, averaged, visibleHours, minutes, view, mode]);

  const first = last?.bucket?.[one[0]] ?? null;
  const second = two ? (last?.bucket?.[two[0]] ?? null) : null;
  return (
    <>
      <section className="wc-panel wc-chart">
        <div className="wc-title">
          <h3>运行趋势</h3>
          <div className="wc-switch">
            {["温度", "压力", "流量"].map((k, i) => (
              <button key={k} aria-pressed={group === i} onClick={() => setGroup(i)}>
                {k}
              </button>
            ))}
          </div>
          <select
            aria-label="时间范围"
            value={hours}
            onChange={(e) => {
              setFullHour(false);
              setPinned(undefined);
              setHours(Number(e.target.value));
            }}
          >
            {[1, 6, 24].map((h) => (
              <option key={h} value={h}>
                {h} 小时
              </option>
            ))}
          </select>
        </div>
        {cachedAt && (
          <div role="status" className="wc-cached">
            趋势刷新失败，显示上次成功查询的数据 · {cachedAt}
          </div>
        )}
        <div
          className="wc-summary"
          title={last && data ? stamp(last.time) + " · 最近 " + data.step + " 秒分段均值" : undefined}
        >
          {last && data && (
            <div className="wc-interval">
              <small>{data.step} 秒均值</small>
              <time dateTime={new Date(last.time).toISOString()}>{stamp(last.time, "HH:mm:ss")}</time>
            </div>
          )}
          {selected.map(([key, , title, p, c]) => (
            <div key={key}>
              <small>
                <i style={{ background: `var(${c})` }} />
                {title}
              </small>
              <b>{num(last?.bucket?.[key], p)}</b>
            </div>
          ))}
          {two ? (
            <div>
              <small>{group ? "供回压差" : "供回温差"}</small>
              <b>{group ? diff(first, second, 4) : diff(second, first, 2)}</b>
            </div>
          ) : (
            <>
              <div>
                <small>区间最低均值</small>
                <b>{num(flow?.low, 2)}</b>
              </div>
              <div>
                <small>区间最高均值</small>
                <b>{num(flow?.high, 2)}</b>
              </div>
            </>
          )}
        </div>
        {empty ? (
          <div className="wc-empty">{data ? "时段内无有效读数" : error || "正在读取趋势…"}</div>
        ) : (
          <div
            role="img"
            aria-label={
              (view ? "10 分钟" : hours + " 小时") +
              ["温度", "压力", "流量"][group] +
              " · " +
              (averaged ? minutes + " 分钟加权均线与高低范围" : "分段均值")
            }
            className={"wc-plot" + (history ? " large" : "")}
            ref={root}
          />
        )}
        {view && source && (
          <div className="wc-window">
            <span>
              {history
                ? windowTime
                : view.start === view.max
                  ? "近 10 分钟"
                  : stamp(view.data.rows[0].time, "HH:mm") + " – " + stamp(view.data.until, "HH:mm")}
            </span>
            <input
              type="range"
              min={0}
              max={view.max}
              step={1}
              value={view.start}
              aria-label="在一小时内滑动查看 10 分钟曲线"
              aria-valuetext={windowTime}
              title={windowTime + (history ? " · 拖动回看" : " · 拖动回看，滑到最右侧跟随最新采样")}
              onChange={(e) => {
                const i = e.currentTarget.valueAsNumber;
                slide(i === view.max && !eventAt ? undefined : source.rows[i].time);
              }}
            />
            {eventAt && pinned != null && <button onClick={() => slide()}>回到事件</button>}
            <button onClick={() => setFullHour(true)}>
              <ZoomOut size={14} />
              查看整小时
            </button>
          </div>
        )}
        {data && (
          <div className="wc-foot wc-chart-foot">
            <div className="wc-switch" role="group" aria-label="曲线显示">
              <button
                aria-pressed={averaged}
                onClick={() => setAveraged(true)}
                title="按时间距离加权，阴影标出同一窗口内分段均值的最低和最高值。"
              >
                {minutes} 分钟均线
              </button>
              <button
                aria-pressed={!averaged}
                onClick={() => {
                  if (averaged) {
                    setFullHour(false);
                    setPinned(undefined);
                  }
                  setAveraged(false);
                }}
                title="按服务器返回的时间分段逐点显示"
              >
                {data.step} 秒均值
              </button>
            </div>
            {averaged && <span className="wc-band-key">阴影为波动范围</span>}
            {canZoom && fullHour && (
              <button className="wc-zoom-in" onClick={() => setFullHour(false)}>
                <ZoomIn size={14} />
                放大 10 分钟
              </button>
            )}
            {data.gaps > 0 && <span className="wc-warn">{data.gaps} 段缺测</span>}
            {(!data.gaps || history) && (
              <span title={last ? "最近一段 " + stamp(last.time) : undefined}>
                有效 / 已收 {data.good.toLocaleString()} / {data.count.toLocaleString()}
              </span>
            )}
          </div>
        )}
      </section>
      {history && data && source && <History data={data} source={source} hours={hours} />}
    </>
  );
}
export default memo(Trend);

function download(data: Series, scope: string) {
  const csv = [
    ["分段起点 UTC", "有效采样", "已收采样", "分段状态", ...sensors.map((s) => s[1] + " " + s[2])],
    ...data.rows.map((r) => [
      new Date(r.time).toISOString(),
      r.bucket?.good_count ?? 0,
      r.bucket?.sample_count ?? 0,
      r.note ?? "",
      ...sensors.map((s) => r.bucket?.[s[0]] ?? ""),
    ]),
  ]
    .map((line) => line.join(","))
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  link.download = "LN-水冷-" + scope + "-" + stamp(data.until, "YYYYMMDD-HHmmss") + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}
function History({ data, source, hours }: { data: Series; source: Series; hours: number }) {
  return (
    <section className="wc-panel">
      <div className="wc-title wc-history-title">
        <h3>当前窗口 · 最近 10 段均值</h3>
        <span>
          {stamp(data.rows[0]?.time)} — {stamp(data.until)}
        </span>
        {source !== data && (
          <button disabled={!data.count} onClick={() => download(data, "10分钟")}>
            <Download size={15} />
            导出当前 10 分钟
          </button>
        )}
        <button disabled={!source.count} onClick={() => download(source, hours + "小时")}>
          <Download size={15} />
          导出完整 {hours} 小时 CSV
        </button>
      </div>
      <div className="wc-scroll">
        <table>
          <thead>
            <tr>
              <th>分段起点</th>
              <th>有效 / 已收</th>
              {sensors.map((s) => (
                <th key={s[0]}>
                  {s[1]} {s[2]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows
              .slice(-10)
              .reverse()
              .map(({ time, bucket: b, note }) => (
                <tr key={time}>
                  <td>{stamp(time)}</td>
                  <td>
                    {b ? b.good_count + " / " + b.sample_count : ""}
                    {note && (
                      <span className={note === "缺测" ? "wc-warn" : "wc-muted"}>
                        {b ? " · " : ""}
                        {note}
                      </span>
                    )}
                  </td>
                  {sensors.map(([field, , , p]) => (
                    <td key={field}>{num(b?.[field], p)}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className="wc-foot">
        <span>
          当前窗口 · 有效 / 已收 {data.good.toLocaleString()} / {data.count.toLocaleString()}
        </span>
        <span>已收为实际收到的采样数，缺测仅统计无记录的完整分段</span>
      </div>
    </section>
  );
}
