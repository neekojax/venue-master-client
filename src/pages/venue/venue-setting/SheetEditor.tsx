import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Form, Input, message, Modal, Select } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { recordFormModal } from "@/components/edit-modal/appearance";
import {
  canSync,
  type Config,
  effectiveMode,
  modes,
  type SyncKind,
  type SyncResult,
  type Target,
  validLink,
} from "./sheetConfig";

import { fetchPost } from "@/helper/fetchHelper";
import { t } from "@/locales";
import { useSubmissionReceipt } from "@/pages/reviews/my-submissions";
export function SheetEditor({
  target,
  config,
  base,
  endpoint,
  canManage,
  close,
}: {
  target: Target;
  config?: Config;
  base?: Config;
  endpoint: string;
  canManage: boolean;
  close: () => void;
}) {
  const [form] = Form.useForm<Config>();
  const [changed, setChanged] = useState(false);
  const cache = useQueryClient();
  const yesterday = dayjs().subtract(1, "day");
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>([yesterday, yesterday]);
  const receipt = useSubmissionReceipt(target.org);
  const isDefault = target.id === 0;
  const init = config ?? {
    sheet_url: "",
    fault_sync_mode: isDefault ? 0 : 3,
    event_sync_mode: isDefault ? 0 : 3,
  };
  const options = modes.slice(0, isDefault ? 3 : 4).map((name, value) => ({ value, label: t(name) }));
  const save = useMutation({
    mutationFn: (values: Config) =>
      fetchPost(endpoint, {
        id: config?.id ?? 0,
        venue_id: target.id,
        sheet_url: (values.sheet_url ?? "").trim(),
        fault_sync_mode: values.fault_sync_mode,
        event_sync_mode: values.event_sync_mode,
      }),
    onSuccess: (res) => {
      receipt(res.data.review_id);
      close();
    },
    onError: (err) => message.error(err.message),
  });
  const fault = canSync(effectiveMode("fault_sync_mode", config, base));
  const event = target.org !== "LN" && canSync(effectiveMode("event_sync_mode", config, base));
  const sync = useMutation({
    mutationFn: async (kind: SyncKind): Promise<SyncResult> => {
      if (!range) throw new Error(t("请选择日期范围"));
      const response = await fetchPost("/venue/googleSheetSync/" + encodeURIComponent(target.org), {
        venue_id: target.id,
        kind,
        start_date: range[0].format("YYYY-MM-DD"),
        end_date: range[1].format("YYYY-MM-DD"),
      });
      return response.data;
    },
    onSuccess: (result) => {
      if (result.created + result.updated === 0) return;
      void cache.invalidateQueries({
        predicate: ({ queryKey: [key, ...scope] }) =>
          typeof key === "string" &&
          (key.startsWith("venue-detail-") || key === "venue-daily-trend" || key.startsWith("event-")) &&
          (scope.includes(target.org) || key === "event-log-list"),
      });
    },
  });
  const busy = sync.isPending || save.isPending;
  const result = sync.data;
  const empty = result && result.created + result.updated + result.skipped + result.failed === 0;
  return (
    <Modal
      {...recordFormModal}
      open
      title={t("Google 表格") + " · " + target.org + " / " + target.name}
      onCancel={close}
      closable={!busy}
      maskClosable={!busy}
      keyboard={!busy}
      cancelButtonProps={{ disabled: busy }}
      okText={t("提交审核")}
      cancelText={t("取消")}
      onOk={() => form.submit()}
      confirmLoading={save.isPending}
      okButtonProps={{ disabled: !changed || sync.isPending }}
    >
      <Form
        form={form}
        layout="vertical"
        disabled={busy}
        initialValues={init}
        onFinish={(v) => save.mutate(v)}
        onValuesChange={(_, values) => {
          sync.reset();
          setChanged(
            values.sheet_url !== init.sheet_url ||
              values.fault_sync_mode !== init.fault_sync_mode ||
              values.event_sync_mode !== init.event_sync_mode,
          );
        }}
      >
        <Form.Item
          label={t("Google 表格链接")}
          name="sheet_url"
          dependencies={["fault_sync_mode", "event_sync_mode"]}
          rules={[
            ({ getFieldValue }) => ({
              validator: async (_, text: string) => {
                const required = [getFieldValue("fault_sync_mode"), getFieldValue("event_sync_mode")].some(
                  (m) => m === 1 || m === 2,
                );
                if (!text?.trim() && !required) return;
                if (!validLink.test(text?.trim())) throw new Error(t("请填写有效的 Google 表格链接"));
              },
            }),
          ]}
        >
          <Input.TextArea
            rows={3}
            maxLength={2048}
            placeholder="https://docs.google.com/spreadsheets/d/…/edit"
          />
        </Form.Item>
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Form.Item name="fault_sync_mode" label={t("故障统计")}>
            <Select options={options} />
          </Form.Item>
          <Form.Item name="event_sync_mode" label={t("事件日志")}>
            <Select options={options} />
          </Form.Item>
        </div>
        {!isDefault && (
          <div className="mb-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            {t("组织默认表")}{" "}
            {base ? (
              <>
                {t("故障统计")} · {t(modes[base.fault_sync_mode])} {t("事件日志")} ·{" "}
                {t(modes[base.event_sync_mode])}{" "}
                {validLink.test(base.sheet_url) && (
                  <a target="_blank" rel="noopener noreferrer" href={base.sheet_url}>
                    {t("打开 Google 表格")}
                  </a>
                )}
              </>
            ) : (
              t("未配置")
            )}
          </div>
        )}
        <div className="text-xs leading-5 text-slate-500">
          {isDefault ? t("仅影响继承此表的场地。") : t("故障统计和事件日志可分别继承组织默认表。")}{" "}
          {t("审核通过后，下一轮采集使用新配置。")}
        </div>
      </Form>
      {canManage && (fault || event) && (
        <section className="mt-4 border-t border-slate-200 pt-4" aria-label={t("历史数据同步")}>
          <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-medium">{t("历史数据同步")}</span>
            <span className="text-xs text-slate-500">
              {changed
                ? t("配置有改动，请先还原或提交审核")
                : isDefault
                  ? t("仅同步继承该项的场地")
                  : t("仅同步当前场地")}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DatePicker.RangePicker
              className="min-w-0 flex-auto"
              value={range}
              disabled={busy || changed}
              disabledDate={(d) => d.isAfter(dayjs(), "day")}
              presets={[
                { label: t("昨天"), value: [yesterday, yesterday] },
                { label: t("最近 7 天"), value: [yesterday.subtract(6, "day"), yesterday] },
                { label: t("最近 30 天"), value: [yesterday.subtract(29, "day"), yesterday] },
              ]}
              onChange={(dates) => {
                setRange(dates?.[0] && dates[1] ? [dates[0], dates[1]] : null);
                sync.reset();
              }}
            />
            {fault && (
              <Button
                disabled={busy || changed || !range}
                loading={sync.isPending && sync.variables === "fault"}
                onClick={() => sync.mutate("fault")}
              >
                {t("同步故障统计")}
              </Button>
            )}
            {event && (
              <Button
                disabled={busy || changed || !range}
                loading={sync.isPending && sync.variables === "event"}
                onClick={() => sync.mutate("event")}
              >
                {t("同步事件日志")}
              </Button>
            )}
          </div>
          <div aria-live="polite">
            {sync.isError && <Alert className="mt-3" type="error" showIcon message={sync.error.message} />}
            {result && (
              <Alert
                className="mt-3"
                showIcon
                type={result.failed ? "warning" : empty ? "info" : "success"}
                message={
                  <div className="flex flex-wrap gap-x-3">
                    <strong>{sync.variables === "fault" ? t("故障统计") : t("事件日志")}</strong>
                    {empty ? (
                      t("所选日期没有可同步的数据")
                    ) : (
                      <>
                        <span>
                          {t("新增")} {result.created}
                        </span>
                        <span>
                          {t("更新")} {result.updated}
                        </span>
                        <span>
                          {t("跳过")} {result.skipped}
                        </span>
                        <span className={result.failed ? "text-red-600" : ""}>
                          {t("失败")} {result.failed}
                        </span>
                      </>
                    )}
                  </div>
                }
                description={
                  result.failed_dates?.length
                    ? t("失败日期 {{dates}}", { dates: result.failed_dates.join(", ") })
                    : undefined
                }
              />
            )}
          </div>
        </section>
      )}
    </Modal>
  );
}
