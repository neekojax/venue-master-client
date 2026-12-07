import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Tag } from "antd";
import type { ColumnType } from "antd/es/table";

import type { AssetPoolRecord } from "@/pages/mining/type";
import { reviewPath } from "@/pages/reviews/review-navigation";
import type { Review } from "@/pages/reviews/review-presentation";

export type TimelineRow = AssetPoolRecord & { submissions?: Review[]; previewOnly?: boolean };

// 新增申请用申请编号区分。多个修改/删除申请可以分别挂在同一条正式记录上。
export function withPendingRows(records: AssetPoolRecord[], submissions: Review[]): TimelineRow[] {
  const rows = new Map<number, TimelineRow>(records.map((r) => [r.id, { ...r }]));
  const previews: TimelineRow[] = [];
  for (const submission of submissions) {
    if (submission.status !== "pending") continue;
    const create = submission.operation.endsWith(".create");
    const row = create ? undefined : rows.get(submission.target_id);
    if (row) {
      (row.submissions ??= []).push(submission);
    } else {
      // 记录已被其他申请移除时，依然展示本人尚未办结的申请；快照行不提供编辑或删除操作。
      const snapshot = create ? submission.after : submission.before;
      const fields = snapshot && typeof snapshot === "object" ? snapshot : {};
      previews.push({
        ...fields,
        id: -submission.id,
        previewOnly: true,
        submissions: [submission],
      } as TimelineRow);
    }
  }
  return [...previews, ...rows.values()];
}

export function withPendingColumns(
  columns: ColumnType<TimelineRow>[],
  organization: string,
): ColumnType<TimelineRow>[] {
  return columns.map((column) => ({
    ...column,
    render(value, row, index) {
      if (row.previewOnly && column.key === "action") return "—";
      const renderValue = (v: unknown) =>
        column.render ? (column.render(v, row, index) as ReactNode) : (v as ReactNode);
      const current = renderValue(value);
      const field = column.dataIndex;
      if (!row.submissions?.length || typeof field !== "string") return current;
      return (
        <>
          {current}
          {row.submissions.map((review) => {
            const action = review.operation.split(".")[1];
            const before = review.before as Record<string, unknown> | null;
            const after = review.after as Record<string, unknown> | null;
            const changed =
              action === "update" && after && field in after && after[field] !== before?.[field];
            if (!changed && field !== "start_time") return null;
            return (
              <div key={review.id}>
                {changed && (
                  <small className="block text-amber-800">申请改为 {renderValue(after[field])}</small>
                )}
                {field === "start_time" && (
                  <Link to={reviewPath(review.id, organization)} state={{ reviewFrom: "history" }}>
                    <Tag color="gold">
                      {{ create: "新增待审核", update: "修改待审核", delete: "删除待审核" }[action]} · #
                      {review.id}
                    </Tag>
                  </Link>
                )}
              </div>
            );
          })}
        </>
      );
    },
  }));
}
