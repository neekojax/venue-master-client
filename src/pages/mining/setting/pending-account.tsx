import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Tag } from "antd";

import { reviewPath } from "@/pages/reviews/review-navigation";
import { type Difference, differences, type Review } from "@/pages/reviews/review-presentation";

type AccountNotice = { id: number; deletion: boolean; addBackup: boolean; changes: Difference[] };

// 主账户申请可能同时变更备用账户；同名账户也必须按各自的数据库 ID 对齐。
export function accountNotices(reviews: Review[], canEdit: boolean, canDelete: boolean, canCreate: boolean) {
  const byAccount = new Map<number, AccountNotice[]>();
  for (const review of reviews) {
    const deletion = review.operation === "mining-account.delete";
    const update = review.operation === "mining-account.update";
    const addBackup = review.operation === "mining-account.add-backup";
    if (
      review.status !== "pending" ||
      !((update && canEdit) || (deletion && canDelete) || (addBackup && canCreate))
    )
      continue;

    const affected = new Map<number, Difference[]>();
    if (review.target_id > 0) affected.set(review.target_id, []);
    for (const change of differences(review)) {
      const id = Number(change.recordKey);
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      const fields = affected.get(id) ?? [];
      fields.push(change);
      affected.set(id, fields);
    }
    for (const [id, changes] of affected) {
      const notices = byAccount.get(id) ?? [];
      notices.push({ id: review.id, deletion, addBackup, changes });
      byAccount.set(id, notices);
    }
  }
  return byAccount;
}

// 场地和归属分别与场地名、子账户显示在同一列。
const fieldColumns: Record<string, string> = { venue_id: "venue_name", owner_type: "pool_name" };

export function AccountReviewCell({
  children,
  notices,
  column,
  organization,
}: {
  children: ReactNode;
  notices: AccountNotice[];
  column: string;
  organization: string;
}) {
  return (
    <>
      {children}
      {notices.map((notice) => {
        const changes = notice.deletion
          ? []
          : notice.changes.filter((change) => (fieldColumns[change.fieldKey] ?? change.fieldKey) === column);
        if (column !== "pool_name" && !changes.length) return null;
        return (
          <div key={notice.id}>
            {column === "pool_name" && (
              <Link to={reviewPath(notice.id, organization)} state={{ reviewFrom: "history" }}>
                <Tag color="gold">
                  {notice.addBackup ? "添加备用矿池待审核" : notice.deletion ? "删除待审核" : "修改待审核"} ·
                  #{notice.id}
                </Tag>
              </Link>
            )}
            {changes.map((change) => (
              <small key={change.fieldKey} className="block break-words text-amber-800">
                {notices.length > 1 && `#${notice.id} · `}
                {change.fieldKey === "owner_type" && "归属"}
                {change.fieldKey === "link" ? "申请更改观察链接" : `申请改为 ${change.after}`}
              </small>
            ))}
          </div>
        );
      })}
    </>
  );
}
