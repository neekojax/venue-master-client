import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Descriptions, Table, Typography } from "antd";
import {
  changeSummary,
  differences,
  operationName,
  type Review,
  statuses,
  subject,
} from "./review-presentation";

import { fetchPost } from "@/helper/fetchHelper";
export { operationName, type Review, statuses } from "./review-presentation";

export function ReviewSummary({ row }: { row: Review }) {
  return (
    <div style={{ maxWidth: 560, overflowWrap: "anywhere" }}>
      <strong>
        {operationName(row.operation)} · {subject(row)}
      </strong>
      <div>
        <Typography.Text type="secondary" ellipsis={{ tooltip: true }} style={{ maxWidth: "100%" }}>
          {changeSummary(differences(row))}
        </Typography.Text>
      </div>
    </div>
  );
}

// 只在提交人真正展开已结束的申请后确认已读；列表和铃铛预览均不触发。
function ReadReceipt({ id, org, actor }: { id: number; org: string; actor: string }) {
  const client = useQueryClient();
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    fetchPost(`/reviews/${id}/read?organization=${encodeURIComponent(org)}`, {})
      .then(() => {
        void client.invalidateQueries({ queryKey: ["review-notifications", actor] });
        void client.invalidateQueries({ queryKey: ["reviews", actor, org, "workspace"] });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [client, id, org, actor, attempt]);
  return failed ? (
    <Alert
      type="warning"
      message="已读状态未保存"
      action={
        <Button size="small" onClick={() => retry(attempt + 1)}>
          重试
        </Button>
      }
    />
  ) : null;
}

// 资产源的旧快照还保存了提交时的时间线，单独展示，避免把这些关联记录误列为删除。
function AssetTimelineBasis({ row }: { row: Review }) {
  if (
    !row.operation.startsWith("asset-source.") ||
    !row.before ||
    typeof row.before !== "object" ||
    !("effective_records" in row.before)
  )
    return null;
  const records = row.before.effective_records;
  const version = "mapping_version" in row.before ? row.before.mapping_version : null;
  return (
    <details className="mt-3">
      <summary>提交时的关联时间线（{Array.isArray(records) ? records.length : 0} 条）</summary>
      {typeof version === "string" && <p>映射版本时间：{version}</p>}
      <Table
        size="small"
        rowKey="id"
        pagination={false}
        dataSource={Array.isArray(records) ? records : []}
        locale={{ emptyText: "提交时没有关联时间线记录" }}
        columns={[
          { title: "记录编号", dataIndex: "id" },
          { title: "开始时间", dataIndex: "start_time" },
          { title: "结束时间", dataIndex: "end_time" },
          { title: "托管台数", dataIndex: "hosted_machine" },
          { title: "理论算力（TH/s）", dataIndex: "theoretical_hashrate" },
        ]}
      />
    </details>
  );
}

export function ReviewDetails({ row, readInOrganization, fieldLabel }: {
  row: Review;
  readInOrganization?: string;
  fieldLabel?: (fieldKey: string) => string;
}) {
  const actor = localStorage.getItem("user_id") ?? "";
  const changes = differences(row);
  const grouped = changes.some((change) => change.group);
  return (
    <>
      {row.result_unread &&
        readInOrganization &&
        readInOrganization !== "PLATFORM" &&
        row.applicant === "user:" + actor &&
        (row.status === "approved" || row.status === "rejected") && (
          <ReadReceipt id={row.id} org={readInOrganization} actor={actor} />
        )}
      <Typography.Title level={5}>变更明细</Typography.Title>
      <Table
        size="small"
        rowKey={(r) => JSON.stringify([r.recordKey, r.group, r.field])}
        pagination={false}
        dataSource={changes}
        locale={{ emptyText: "快照未记录字段差异" }}
        style={{ overflowWrap: "anywhere" }}
        columns={[
          ...(grouped
            ? [
                {
                  title: row.operation.startsWith("mining-account.") ? "子账户号" : "涉及记录",
                  dataIndex: "group",
                },
              ]
            : []),
          {
            title: "字段",
            dataIndex: "field",
            render: (field, change) => {
              const label = fieldLabel?.(change.fieldKey) ?? field;
              const text = change.poolCategory ? `${label}（${change.poolCategory}）` : label;
              return fieldLabel ? <span title={change.fieldKey}>{text}</span> : text;
            },
          },
          { title: "变更前", dataIndex: "before" },
          { title: "申请变更为", dataIndex: "after", render: (v: string) => <strong>{v}</strong> },
        ]}
      />
      <AssetTimelineBasis row={row} />
      <Typography.Title level={5} className="mt-5">
        处理记录
      </Typography.Title>
      <Descriptions
        size="small"
        column={1}
        items={[
          {
            key: "submitted",
            label: "提交",
            children:
              [
                row.applicant_name || "提交人姓名未找到",
                row.applicant_email !== row.applicant_name && row.applicant_email,
                new Date(row.created_at).toLocaleString(),
              ].filter(Boolean).join(" · "),
          },
          ...(row.decided_at
            ? [
                {
                  key: "decided",
                  label: statuses[row.status],
                  children: [
                    row.reviewer_name,
                    row.reviewer_email !== row.reviewer_name && row.reviewer_email,
                    new Date(row.decided_at).toLocaleString(),
                  ]
                    .filter(Boolean)
                    .join(" · "),
                },
              ]
            : []),
          ...(row.comment && row.status !== "rejected"
            ? [{ key: "comment", label: "处理意见", children: row.comment }]
            : []),
        ]}
      />
    </>
  );
}
