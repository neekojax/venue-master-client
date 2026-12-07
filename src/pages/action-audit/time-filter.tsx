import { Button, DatePicker, message } from "antd";
import dayjs from "dayjs";

export const periods = { "1d": "最近1天", "7d": "最近7天", "1m": "最近一个月" } as const;
export type AuditTime = { period: string; start_time: string; end_time: string };
export const noTime: AuditTime = { period: "", start_time: "", end_time: "" };
export const auditInstant = (date = dayjs()) => date.format("YYYY-MM-DDTHH:mm:ss.SSSZ");

export function AuditTimeFilter({ value, anchor, change }: {
  value: AuditTime; anchor: string; change: (next: AuditTime) => void;
}) {
  const { period } = value;
  const end = period ? dayjs(anchor) : value.end_time ? dayjs(value.end_time) : null;
  const start = period && end
    ? period === "1m" ? end.subtract(1, "month") : end.subtract(period === "7d" ? 168 : 24, "hour")
    : value.start_time ? dayjs(value.start_time) : null;
  function custom(from: dayjs.Dayjs | null, to: dayjs.Dayjs | null) {
    if (from && to && from.isAfter(to)) {
      message.warning("开始时间不能晚于结束时间");
      return;
    }
    change({ period: "", start_time: from ? auditInstant(from) : "", end_time: to ? auditInstant(to) : "" });
  }
  return (
    <div className="audit-time-filter" role="group" aria-label="按操作开始时间筛选">
      <span>操作时间</span>
      <div className="audit-time-inputs">
        <DatePicker aria-label="开始时间" placeholder="开始时间" showTime format="YYYY-MM-DD HH:mm:ss" value={start}
          onChange={(date) => custom(date?.startOf("second") ?? null, end)} />
        <span>至</span>
        <DatePicker aria-label="结束时间" placeholder="结束时间" showTime format="YYYY-MM-DD HH:mm:ss" value={end}
          onChange={(date) => custom(start, date?.endOf("second") ?? null)} />
      </div>
      <div className="audit-time-presets">
        {Object.entries({ "": "不限时间", ...periods }).map(([key, label]) => {
          const active = key ? key === period : !period && !start && !end;
          return <Button key={key} size="small" type={active ? "primary" : "text"} aria-pressed={active}
            onClick={() => change({ ...noTime, period: key })}>{label}</Button>;
        })}
      </div>
    </div>
  );
}
