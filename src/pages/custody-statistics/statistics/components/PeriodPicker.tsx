import { useState } from "react";
import { Button, DatePicker, InputNumber, Popover, Segmented, Space } from "antd";
import dayjs from "dayjs";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { type FeeMode, maxDays } from "../fees";

import { t } from "@/locales";

const presets = [1, 7, 30, 90];

type Props = {
  mode: FeeMode;
  days: number;
  month: dayjs.Dayjs;
  setMode: (mode: FeeMode) => void;
  setDays: (days: number) => void;
  setMonth: (month: dayjs.Dayjs) => void;
};

export default function PeriodPicker({ mode, days, month, setMode, setDays, setMonth }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<number | null>(days);
  const valid = draft !== null && Number.isInteger(draft) && draft >= 1 && draft <= maxDays;
  function apply() {
    if (!valid) return;
    setDays(draft);
    setOpen(false);
  }
  return (
    <div className="fee-period">
      <Segmented<FeeMode>
        options={[
          { label: t("按天数"), value: "day" },
          { label: t("按月"), value: "month" },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === "day" ? (
        <div className="fee-days">
          {presets.map((n) => (
            <Button key={n} type="text" aria-pressed={days === n} onClick={() => setDays(n)}>
              {t("近{{days}}天", { days: n })}
            </Button>
          ))}
          <Popover
            open={open}
            trigger="click"
            placement="bottom"
            onOpenChange={(show) => {
              setDraft(days);
              setOpen(show);
            }}
            title={t("自定义天数") + " (1–" + maxDays + ")"}
            content={
              <div className="fee-custom-days">
                <InputNumber
                  status={draft !== null && !valid ? "error" : undefined}
                  aria-label={t("天数")}
                  value={draft}
                  onChange={setDraft}
                  onPressEnter={apply}
                  addonAfter={t("天")}
                />
                <Button type="primary" disabled={!valid} onClick={apply}>
                  {t("应用")}
                </Button>
              </div>
            }
          >
            <Button type="text" aria-pressed={!presets.includes(days)}>
              {presets.includes(days) ? t("自定义") : t("近{{days}}天", { days })}
              <ChevronDown size={13} />
            </Button>
          </Popover>
        </div>
      ) : (
        <div className="fee-month">
          <Space.Compact>
            <Button
              aria-label={t("上一月")}
              icon={<ChevronLeft size={15} />}
              onClick={() => setMonth(month.subtract(1, "month"))}
            />
            <DatePicker
              picker="month"
              aria-label={t("选择月份")}
              allowClear={false}
              value={month}
              disabledDate={(value) => value.isAfter(dayjs(), "month")}
              onChange={setMonth}
            />
            <Button
              aria-label={t("下一月")}
              disabled={month.isSame(dayjs(), "month")}
              icon={<ChevronRight size={15} />}
              onClick={() => setMonth(month.add(1, "month"))}
            />
          </Space.Compact>
          <Button type="link" onClick={() => setMonth(dayjs().startOf("month"))}>
            {t("本月")}
          </Button>
        </div>
      )}
    </div>
  );
}
