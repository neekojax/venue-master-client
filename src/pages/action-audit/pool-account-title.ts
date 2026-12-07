import type { Review } from "../reviews/review-presentation";
import { objectKey } from "./field-labels";
import type { Change } from "./model";

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function poolIdentity(change: Change, review?: Review) {
  const deleting = change.action === "delete";
  const side = deleting ? "old" : "new";
  const fields = change.fields;
  let snapshot: Record<string, unknown> | undefined;
  if (review?.status === "approved" && review.operation.startsWith("mining-account.")) {
    const raw = deleting ? review.before : review.after;
    const rows = Array.isArray(raw) ? raw : [raw];
    snapshot = rows.find((row) => {
      const id = row?.id;
      return (Number.isSafeInteger(id) || typeof id === "string") &&
        /^[1-9]\d*$/.test(change.object_id) && String(id) === change.object_id;
    });
  }
  const name = fields?.PoolName ?? fields?.pool_name;
  const category = fields?.PoolCategory ?? fields?.pool_category;
  return {
    name: text(name ? name[side] : snapshot?.pool_name),
    category: text(category ? category[side] : snapshot?.pool_category),
  };
}

export function needsPoolSnapshot(change: Change) {
  if (objectKey(change.object_type) !== "mining_pools") return false;
  const { name, category } = poolIdentity(change);
  return !name || !category;
}

export function approvedReviewChange(changes: Change[]) {
  return changes.find((change) =>
    objectKey(change.object_type) === "change_reviews" &&
    (change.fields?.Status ?? change.fields?.status)?.new === "approved"
  );
}

export function poolAccountTitle(change: Change, review?: Review) {
  if (objectKey(change.object_type) !== "mining_pools") return;
  const { name, category } = poolIdentity(change, review);
  if (!name && !category) return;
  const label = name || `矿池账户 #${change.object_id}`;
  return category ? `${label}（${category}）` : label;
}
