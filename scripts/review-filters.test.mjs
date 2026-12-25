import assert from "node:assert/strict";
import test from "node:test";
import { reviewFilters, reviewParams, reviewQuery } from "../src/pages/reviews/review-filters.ts";

const reviewer = { read: true, decide: true, audit: false };
const submitter = { ...reviewer, decide: false };
const parse = (url, access = reviewer) => reviewFilters(new URLSearchParams(url), access);

test("合并列表默认不筛状态，旧链接仍能定位本人申请和待办", () => {
  assert.deepEqual(reviewQuery("NS", parse("")), { organization: "NS", view: "related", page: 1 });
  assert.equal(parse("view=mine").relation, "mine");
  assert.equal(parse("view=pending").relation, "pending");
  assert.equal(parse("view=pending&status=approved").status, "pending");
  assert.equal(parse("view=related&relation=mine&status=approved").status, "approved");
});

test("切换账号和组织后，失效的审核及审计筛选不会继续请求原视图", () => {
  assert.equal(parse("view=reviewed", submitter).view, "related");
  assert.equal(parse("view=related&relation=pending", submitter).relation, "");
  assert.equal(parse("view=history").view, "related");
  assert.equal(parse("view=history", { ...submitter, audit: true }).view, "history");
  assert.equal(parse("view=reviewed&status=pending").status, "");
  assert.equal(parse("view=reviewed&status=rejected").status, "rejected");
});

test("保留分页和筛选，提交时间包含所选结束日全天", () => {
  const f = parse("view=related&relation=mine&status=rejected&from=2026-12-31&to=2026-12-31&page=3");
  assert.deepEqual(parse(reviewParams(f)), f);
  assert.deepEqual(reviewQuery("CANG", f), {
    organization: "CANG",
    view: "related",
    page: 3,
    status: "rejected",
    relation: "mine",
    start_time: new Date(2026, 11, 31).toISOString(),
    end_time: new Date(2027, 0, 1).toISOString(),
  });
  assert.equal(parse("from=2026-02-30&to=2026-03-10").from, "");
  assert.equal(parse("from=2026-03-11&to=2026-03-10").to, "");
  assert.equal(parse("page=-3").page, 1);
});
