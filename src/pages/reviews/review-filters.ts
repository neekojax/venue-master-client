import dayjs from "dayjs";

export type ReviewView = "related" | "reviewed" | "history";
type Relation = "" | "mine" | "pending";
type Status = "" | "pending" | "approved" | "rejected";
export type ReviewFilters = {
  view: ReviewView;
  relation: Relation;
  status: Status;
  from: string;
  to: string;
  page: number;
};
export type ReviewAccess = { read: boolean; decide: boolean; audit: boolean };
export const pageSize = 20;

const validDay = (d: string) => /^\d{4}-\d\d-\d\d$/.test(d) && dayjs(d).format("YYYY-MM-DD") === d;

export function reviewFilters(params: URLSearchParams, access: ReviewAccess): ReviewFilters {
  const requested = params.get("view");
  let view: ReviewView = "related";
  if (requested === "reviewed" && access.decide) view = "reviewed";
  if (access.audit && (requested === "history" || (!access.read && !access.decide))) view = "history";
  // 原来的待办和本人列表链接，映射为「与我相关」的关系筛选。
  const legacy = requested === "mine" || requested === "pending";
  const role = legacy ? requested : params.get("relation");
  const relation =
    view === "related" && ((role === "pending" && access.decide) || (role === "mine" && access.read))
      ? role
      : "";
  const rawStatus = params.get("status");
  let status: Status = "";
  if (relation === "pending" || (view === "related" && !access.read)) status = "pending";
  else if (rawStatus === "approved" || rawStatus === "rejected") status = rawStatus;
  else if (rawStatus === "pending" && view !== "reviewed") status = rawStatus;
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const valid = validDay(from) && validDay(to) && from <= to;
  const page = Number(params.get("page"));
  return {
    view,
    relation,
    status,
    from: valid ? from : "",
    to: valid ? to : "",
    page: Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1,
  };
}

export function reviewParams(f: ReviewFilters) {
  const params = new URLSearchParams({ view: f.view });
  if (f.relation) params.set("relation", f.relation);
  if (f.status && f.relation !== "pending") params.set("status", f.status);
  if (f.from && f.to) {
    params.set("from", f.from);
    params.set("to", f.to);
  }
  if (f.page > 1) params.set("page", String(f.page));
  return params;
}

export function reviewQuery(organization: string, f: ReviewFilters) {
  return {
    organization,
    view: f.view,
    page: f.page,
    ...(f.relation && { relation: f.relation }),
    ...(f.status && { status: f.status }),
    ...(f.from &&
      f.to && {
        start_time: dayjs(f.from).startOf("day").toISOString(),
        end_time: dayjs(f.to).add(1, "day").startOf("day").toISOString(),
      }),
  };
}
