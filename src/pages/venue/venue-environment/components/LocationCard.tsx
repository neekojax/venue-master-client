import { CircleMinus, Clock3, CloudFog, Droplet, Thermometer } from "lucide-react";
import type { Probe, ReadingNotice } from "../environment";
import { getReadingNotice, hasZeroReadings, isDelayed, isFault, usesIntakeReference } from "../environment";

import { t } from "@/locales";

function ReadingValue({
  value,
  unit,
  notice,
}: {
  value: string | number | null | undefined;
  unit: string;
  notice?: ReadingNotice;
}) {
  return (
    <dd data-level={notice?.level} title={notice ? t("按低海拔风冷 S19 / S19 Pro 进风条件参考") : undefined}>
      {value == null ? (
        "—"
      ) : (
        <>
          <span className="env-value">
            {value}
            <small>{unit}</small>
          </span>
          {notice && <span className="env-reading-notice">{t(notice.label)}</span>}
        </>
      )}
    </dd>
  );
}

export default function LocationCard({
  probe,
  venueUpdatedAt,
  now,
}: {
  probe: Probe;
  venueUpdatedAt: string;
  now: number;
}) {
  const fault = isFault(probe);
  const noReading =
    hasZeroReadings(probe) ||
    (probe.temperature == null && probe.humidity == null && probe.dew_point == null);
  const showReportTime = (fault && noReading) || probe.last_update !== venueUpdatedAt;
  const hasReference = !noReading && usesIntakeReference(probe.location);
  const temperatureNotice = hasReference ? getReadingNotice("temperature", probe.temperature) : undefined;
  const readings = [
    {
      key: "humidity",
      label: t("湿度"),
      icon: Droplet,
      value: probe.humidity,
      unit: "%",
      notice: hasReference ? getReadingNotice("humidity", probe.humidity) : undefined,
    },
    { key: "dew-point", label: t("凝露值"), icon: CloudFog, value: probe.dew_point?.toFixed(1), unit: "°C" },
  ];

  return (
    <li className="env-probe">
      <div className="env-probe-head">
        <h4>{probe.location || probe.device || "—"}</h4>
        <span
          className={fault ? "env-state env-state-fault" : noReading ? "env-state" : "env-state env-state-ok"}
        >
          {fault ? t("设备异常") : noReading ? t("暂无数据") : t("设备正常")}
        </span>
      </div>
      {noReading ? (
        <div className="env-no-readings">
          <CircleMinus size={20} strokeWidth={1.6} aria-hidden="true" />
          {t("暂无有效读数")}
        </div>
      ) : (
        <>
          <dl className="env-temperature">
            <dt>
              <Thermometer size={15} aria-hidden="true" />
              {t("温度")}
            </dt>
            <ReadingValue value={probe.temperature} unit="°C" notice={temperatureNotice} />
          </dl>
          <dl className="env-secondary-readings">
            {readings.map(({ key, icon: Icon, label, value, unit, notice }) => (
              <div key={key}>
                <dt>
                  <Icon size={14} aria-hidden="true" />
                  {label}
                </dt>
                <ReadingValue value={value} unit={unit} notice={notice} />
              </div>
            ))}
          </dl>
        </>
      )}
      {showReportTime && (
        <div className="env-time">
          <Clock3 size={14} aria-hidden="true" />
          <span>
            {t("最后上报时间")} {probe.last_update || "—"}
          </span>
          {isDelayed(probe.last_update, now) && <span className="env-delay">{t("更新延迟")}</span>}
        </div>
      )}
    </li>
  );
}
