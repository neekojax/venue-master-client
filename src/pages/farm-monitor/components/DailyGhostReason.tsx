import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, message, Popconfirm, Space, Typography } from "antd";
import { dailyGhostReasonRequest, GhostReasonUnavailable } from "../daily-mac-stats-api";
import useAnomalyReasonPermissions from "../useAnomalyReasonPermissions";
import { convertUTCToLocal } from "@/utils/date";

import { t } from "@/locales";

interface Props {
  venueType: string;
  siteCode: string;
  statDate: string;
}

interface Draft {
  reason: string;
  revision?: string;
}
type Change = Draft & { method: "post" | "put" | "delete" };

export default function DailyGhostReason({ venueType, siteCode, statDate }: Props) {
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
    mutationFn: ({ method, reason, revision }: Change) =>
      dailyGhostReasonRequest(venueType, siteCode, statDate, method, { reason, revision }),
    onSuccess: (data) => {
      cache.setQueryData(key, data);
      setDraft(null);
      message.success(data ? t("保存成功") : t("已清除"));
    },
    onError: (err: Error) => message.error(err.message),
    onSettled: () => cache.invalidateQueries({ queryKey: ["daily-ghost-reason", siteCode, statDate] }),
  });
  const current = query.data;
  const canWrite = current ? canEdit : canCreate;
  return (
    <section
      aria-label={t("幽灵机原因")}
      className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-2 rounded-md border border-solid border-gray-200 px-4 py-3"
    >
      <strong>{t("幽灵机原因")}</strong>
      {query.error instanceof GhostReasonUnavailable ? (
        <Typography.Text type="secondary">{query.error.message}</Typography.Text>
      ) : query.isError ? (
        <Space>
          <Typography.Text type="danger">{query.error.message}</Typography.Text>
          <Button type="link" size="small" onClick={() => void query.refetch()}>
            {t("重试")}
          </Button>
        </Space>
      ) : query.isPending ? (
        <Typography.Text type="secondary">{t("加载中")}</Typography.Text>
      ) : draft && canWrite ? (
        <div className="min-w-0 flex-1">
          <Input.TextArea
            aria-label={t("幽灵机原因")}
            value={draft.reason}
            autoFocus
            autoSize={{ minRows: 2, maxRows: 6 }}
            maxLength={1000}
            disabled={save.isPending}
            onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
          />
          <Space className="mt-2">
            <Button
              size="small"
              type="primary"
              loading={save.isPending}
              disabled={!draft.reason.trim() || draft.revision !== current?.revision}
              onClick={() =>
                save.mutate({
                  ...draft,
                  reason: draft.reason.trim(),
                  method: draft.revision ? "put" : "post",
                })
              }
            >
              {t("保存")}
            </Button>
            <Button size="small" disabled={save.isPending} onClick={() => setDraft(null)}>
              {t("取消")}
            </Button>
            {draft.revision !== current?.revision && (
              <Typography.Text type="warning">{t("记录已变更，请取消后重新编辑")}</Typography.Text>
            )}
          </Space>
        </div>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            {current ? (
              <>
                <div className="whitespace-pre-wrap break-words">{current.reason}</div>
                <Typography.Text type="secondary">
                  {current.updatedByName} ·{" "}
                  {convertUTCToLocal(current.updatedAt, "YYYY-MM-DD HH:mm:ss", false, "Asia/Shanghai")}
                </Typography.Text>
              </>
            ) : (
              <Typography.Text type="secondary">{t("暂未填写")}</Typography.Text>
            )}
          </div>
          {canWrite && (
            <Space size={8}>
              <Button
                size="small"
                type="link"
                disabled={save.isPending}
                onClick={() => setDraft({ reason: current?.reason ?? "", revision: current?.revision })}
              >
                {t(current ? "编辑" : "填写原因")}
              </Button>
              {current && (
                <Popconfirm
                  title={t("清除当天的幽灵机原因？")}
                  okText={t("清除")}
                  cancelText={t("取消")}
                  onConfirm={() =>
                    save
                      .mutateAsync({ method: "delete", reason: "", revision: current.revision })
                      .catch(() => undefined)
                  }
                >
                  <Button size="small" danger type="link" loading={save.isPending}>
                    {t("清除")}
                  </Button>
                </Popconfirm>
              )}
            </Space>
          )}
        </>
      )}
    </section>
  );
}
