import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, message, Popconfirm, Select, Space, Typography } from "antd";
import {
  dailyGhostReasonRequest,
  type GhostReason,
  type GhostReasonInput,
  GhostReasonUnavailable,
  ghostStatusLabels,
  ghostVerificationLabels,
} from "../daily-mac-stats-api";
import useAnomalyReasonPermissions from "../useAnomalyReasonPermissions";
import { convertUTCToLocal } from "@/utils/date";

import { t } from "@/locales";

interface Props {
  venueType: string;
  siteCode: string;
  statDate: string;
  supportsRecord: boolean;
}

const countFields = [
  ["added_count", "新增幽灵机台数"],
  ["offline_count", "下线幽灵机台数"],
] as const;
const textFields = [
  ["reason", "原因说明"],
  ["verification_note", "核验说明"],
  ["resolution", "处理结论"],
] as const;

function toDraft(record: GhostReason | null) {
  return {
    added_count: record?.added_count?.toString() ?? "",
    offline_count: record?.offline_count?.toString() ?? "",
    reason: record?.reason ?? "",
    status: record?.status ?? "pending",
    verification_status: record?.verification_status ?? "unverified",
    verification_note: record?.verification_note ?? "",
    resolution: record?.resolution ?? "",
    revision: record?.revision,
  };
}

type Draft = ReturnType<typeof toDraft>;
type Change =
  | { method: "post" | "put"; data: GhostReasonInput }
  | { method: "delete"; data: { revision: string } };

function validCount(value: string) {
  return value === "" || (/^\d+$/.test(value) && Number(value) <= 2147483647);
}

function formatTime(value: string) {
  return convertUTCToLocal(value, "YYYY-MM-DD HH:mm:ss", false, "Asia/Shanghai");
}

function closedTime(record: GhostReason | null, draft: Draft | null) {
  if (draft?.status === "closed" && !record?.closed_at) return t("保存时自动记录");
  if (draft && draft.status !== "closed" && record?.closed_at) return t("保存后清空");
  return record?.closed_at ? formatTime(record.closed_at) : "—";
}

function RecordFields({
  current,
  draft,
  onChange,
  disabled,
}: {
  current: GhostReason | null;
  draft: Draft | null;
  onChange: (draft: Draft) => void;
  disabled: boolean;
}) {
  const id = useId();
  const labels = { status: ghostStatusLabels, verification_status: ghostVerificationLabels };
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {countFields.map(([field, label]) => (
          <div key={field} className="min-w-0">
            <label className="mb-1 block text-xs text-slate-500" htmlFor={id + field}>
              {t(label)}
            </label>
            {draft ? (
              <>
                <Input
                  id={id + field}
                  inputMode="numeric"
                  autoFocus={field === "added_count"}
                  placeholder={t("请输入台数")}
                  suffix={t("台")}
                  value={draft[field]}
                  disabled={disabled}
                  status={!validCount(draft[field]) ? "error" : undefined}
                  onChange={(e) => onChange({ ...draft, [field]: e.target.value.trim() })}
                />
                {!validCount(draft[field]) && (
                  <Typography.Text type="danger" role="alert">
                    {t("请输入 0 至 2147483647 之间的整数")}
                  </Typography.Text>
                )}
              </>
            ) : (
              <strong>{current?.[field]?.toLocaleString() ?? "—"}</strong>
            )}
          </div>
        ))}
        {(["status", "verification_status"] as const).map((field) => {
          const value = current?.[field];
          const options = Object.entries(labels[field]).map(([value, label]) => ({ value, label: t(label) }));
          return (
            <div key={field} className="min-w-0">
              <label className="mb-1 block text-xs text-slate-500" htmlFor={id + field}>
                {field === "status" ? t("处理状态") : t("核验状态")}
              </label>
              {draft ? (
                <Select
                  id={id + field}
                  className="w-full"
                  value={draft[field]}
                  options={options}
                  disabled={disabled}
                  onChange={(next) => onChange({ ...draft, [field]: next })}
                />
              ) : (
                (options.find((option) => option.value === value)?.label ?? "—")
              )}
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {textFields.map(([field, label]) => (
          <div key={field} className="min-w-0">
            <label className="mb-1 block text-xs text-slate-500" htmlFor={id + field}>
              {t(label)}
            </label>
            {draft ? (
              <Input.TextArea
                id={id + field}
                value={draft[field]}
                placeholder={field === "reason" ? t("新增和下线共用一份原因，可稍后补填") : t("选填")}
                autoSize={{ minRows: 2, maxRows: 6 }}
                maxLength={1000}
                disabled={disabled}
                onChange={(e) => onChange({ ...draft, [field]: e.target.value })}
              />
            ) : field === "reason" && !current?.reason ? (
              <span className="text-amber-700">{t("原因未填写")}</span>
            ) : (
              <div className="whitespace-pre-wrap break-words">{current?.[field] || "—"}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DailyGhostReason({ venueType, siteCode, statDate, supportsRecord }: Props) {
  const cache = useQueryClient();
  const key = ["daily-ghost-reason", siteCode, statDate, venueType];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => dailyGhostReasonRequest(venueType, siteCode, statDate, "get", undefined, signal),
    retry: false,
  });
  const { canCreate, canEdit } = useAnomalyReasonPermissions(venueType);
  const [draft, setDraft] = useState<Draft | null>(null);
  const save = useMutation({
    mutationFn: ({ method, data }: Change) =>
      dailyGhostReasonRequest(venueType, siteCode, statDate, method, data),
    onSuccess: (data) => {
      cache.setQueryData(key, data);
      setDraft(null);
      message.success(data ? t("保存成功") : t("删除成功"));
    },
    onError: (err: Error) => message.error(err.message),
    onSettled: () =>
      Promise.all([
        cache.invalidateQueries({ queryKey: ["daily-ghost-reason", siteCode, statDate] }),
        // 同一天的 Agent 可能分布在不同页，场地还可能在多个组织中可见。
        cache.invalidateQueries({
          queryKey: ["site-agent-daily-mac-stats"],
          predicate: (query) => query.queryKey[2] === siteCode,
        }),
      ]),
  });
  if (query.error instanceof GhostReasonUnavailable) {
    return <Typography.Text type="secondary">{query.error.message}</Typography.Text>;
  }
  if (query.isError) {
    return (
      <Space>
        <Typography.Text type="danger">{query.error.message}</Typography.Text>
        <Button type="link" size="small" onClick={() => void query.refetch()}>
          {t("重试")}
        </Button>
      </Space>
    );
  }
  if (query.isPending) return <Typography.Text type="secondary">{t("加载中")}</Typography.Text>;

  // 列表和详情服务可能分批升级，缺少新字段时只允许查看。
  const current = query.data;
  const supported = supportsRecord && (!current || current.status !== undefined);
  const canWrite = supported && (current ? canEdit : canCreate);
  const editing = canWrite ? draft : null;
  const stale = editing && editing.revision !== current?.revision;
  return (
    <section aria-label={t("幽灵机原因")} className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-3">
          <strong>{t("幽灵机原因")}</strong>
          <span className="text-xs text-slate-500">
            {statDate} · {t("全部 Agent")}
          </span>
          {!current && !editing && <span className="text-amber-700">{t("原因未填写")}</span>}
        </div>
        {!editing && canWrite && (
          <Space size={8}>
            <Button
              size="small"
              type="link"
              disabled={save.isPending}
              onClick={() => setDraft(toDraft(current))}
            >
              {current ? t("编辑记录") : t("填写记录")}
            </Button>
            {current && (
              <Popconfirm
                title={t("删除当天的幽灵机记录？")}
                description={t("此操作会同时清除该场地当天所有 Agent 共用的记录。")}
                okText={t("删除")}
                okButtonProps={{ danger: true }}
                cancelText={t("取消")}
                onConfirm={() =>
                  save
                    .mutateAsync({ method: "delete", data: { revision: current.revision } })
                    .catch(() => undefined)
                }
              >
                <Button size="small" danger type="link" loading={save.isPending}>
                  {t("删除记录")}
                </Button>
              </Popconfirm>
            )}
          </Space>
        )}
      </header>
      {!supported && <div className="text-gray-500">{t("当前服务版本尚不支持填报幽灵机记录")}</div>}
      {(current || editing) && (
        <>
          <RecordFields current={current} draft={editing} onChange={setDraft} disabled={save.isPending} />
          <footer className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
              <span>
                {t("闭环时间")} {closedTime(current, editing)}
              </span>
              {current && (
                <span>
                  {current.updatedByName} · {formatTime(current.updatedAt)}
                </span>
              )}
            </div>
            {editing && (
              <Space wrap>
                {stale && (
                  <Typography.Text type="warning">{t("记录已变更，请取消后重新编辑")}</Typography.Text>
                )}
                <Button disabled={save.isPending} onClick={() => setDraft(null)}>
                  {t("取消")}
                </Button>
                <Button
                  type="primary"
                  loading={save.isPending}
                  disabled={!!stale || countFields.some(([field]) => !validCount(editing[field]))}
                  onClick={() =>
                    save.mutate({
                      method: editing.revision ? "put" : "post",
                      data: {
                        ...editing,
                        added_count: editing.added_count === "" ? null : Number(editing.added_count),
                        offline_count: editing.offline_count === "" ? null : Number(editing.offline_count),
                        reason: editing.reason.trim() || null,
                        verification_note: editing.verification_note.trim() || null,
                        resolution: editing.resolution.trim() || null,
                      },
                    })
                  }
                >
                  {t("保存")}
                </Button>
              </Space>
            )}
          </footer>
        </>
      )}
    </section>
  );
}
