import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { ReloadOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Empty, Pagination, Select, Spin, Tabs, Tooltip } from "antd";
import dayjs from "dayjs";
import {
  pageSize,
  type ReviewAccess,
  type ReviewFilters,
  reviewFilters,
  reviewParams,
  reviewQuery,
  type ReviewView,
} from "./review-filters";
import { useOpenReview } from "./review-navigation";
import { noticeSummary, operationName, type Review, statuses, subject } from "./review-presentation";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";

import styles from "./workspace.module.css";

import { fetchGet } from "@/helper/fetchHelper";
import { t } from "@/locales";

type Entry = Review & { relation?: "pending" | "mine" | "reviewed"; can_decide: boolean };
type Page = { items: Entry[]; total: number };

export default function Reviews() {
  const { organization, allows, isPending, error } = useOrganizationPermissions();
  if (isPending) return <Spin className="m-6" />;
  if (error)
    return <Alert type="error" showIcon message={t("读取当前组织权限失败")} description={error.message} />;
  const access = {
    read: allows("change-review:read"),
    decide: allows("change-review:decide"),
    audit: allows("audit:read"),
  };
  if (!access.read && !access.decide && !access.audit)
    return <Alert type="warning" showIcon message={t("当前组织无变更审核权限")} />;
  return <Workspace key={organization} organization={organization} access={access} />;
}

const emptyFilters = { status: "", relation: "", from: "", to: "" } as const;

function Workspace({ organization, access }: { organization: string; access: ReviewAccess }) {
  const [params, setParams] = useSearchParams();
  const openReview = useOpenReview();
  const actor = localStorage.getItem("user_id");
  const filters = reviewFilters(params, access);
  const { view, relation, status, from, to, page } = filters;
  const change = (patch: Partial<ReviewFilters>) =>
    setParams(reviewParams({ ...filters, page: 1, ...patch }), { replace: true });
  const tabs: { key: ReviewView; label: string }[] = [];
  if (access.read || access.decide)
    tabs.push({
      key: "related",
      label: !access.decide ? t("我提交的") : access.read ? t("与我相关") : t("待我审核"),
    });
  if (access.decide) tabs.push({ key: "reviewed", label: t("我审核的") });
  if (access.audit) tabs.push({ key: "history", label: t("全部申请") });
  const showRelation = view === "related" && access.decide && access.read;
  const onlyPending = view === "related" && (relation === "pending" || !access.read);
  const filtered = !!(relation || (status && !onlyPending) || from);
  const query = reviewQuery(organization, filters);
  const list = useQuery({
    queryKey: ["reviews", actor, organization, "workspace", access, query],
    enabled: !!actor && !!organization,
    queryFn: async ({ signal }): Promise<Page> => (await fetchGet("/reviews", query, { signal })).data,
    staleTime: 0,
    refetchOnWindowFocus: "always",
    refetchInterval: view === "related" ? 60_000 : false,
  });
  const total = list.data?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  // 最后一条待办办结后，回到最后一个仍有记录的页码。
  useEffect(() => {
    if (!list.isSuccess || list.isFetching || page <= lastPage) return;
    const next = new URLSearchParams(params);
    if (lastPage > 1) next.set("page", String(lastPage));
    else next.delete("page");
    setParams(next, { replace: true });
  }, [list.isSuccess, list.isFetching, lastPage, page, params, setParams]);

  return (
    <main className={styles.workspace}>
      <header className={styles.heading}>
        <h2>{t("变更审核")}</h2>
        <span>{organization}</span>
        <Button icon={<ReloadOutlined />} loading={list.isFetching} onClick={() => void list.refetch()}>
          {t("刷新")}
        </Button>
      </header>
      <section className={styles.panel}>
        {tabs.length > 1 ? (
          <Tabs
            activeKey={view}
            items={tabs}
            onChange={(key) => change({ ...emptyFilters, view: key as ReviewView })}
          />
        ) : (
          <h3 className={styles.single}>{tabs[0].label}</h3>
        )}
        <div className={styles.filters}>
          {showRelation && (
            <Select
              aria-label={t("与我关系")}
              placeholder={t("与我关系")}
              value={relation || undefined}
              allowClear
              options={[
                { value: "pending", label: t("待我审核") },
                { value: "mine", label: t("我提交的") },
              ]}
              onChange={(value) =>
                change({ relation: value ?? "", status: value === "pending" || onlyPending ? "" : status })
              }
            />
          )}
          <Select
            aria-label={t("审核状态")}
            placeholder={t("审核状态")}
            value={status || undefined}
            disabled={onlyPending}
            allowClear={!onlyPending}
            options={Object.entries(statuses)
              .filter(([key]) => view !== "reviewed" || key !== "pending")
              .map(([value, label]) => ({ value, label: t(label) }))}
            onChange={(value) => change({ status: value ?? "" })}
          />
          <DatePicker.RangePicker
            className={styles.range}
            placeholder={[t("提交开始日期"), t("提交结束日期")]}
            value={from ? [dayjs(from), dayjs(to)] : null}
            onChange={(_, [start, end]) => change({ from: start, to: end })}
          />
          <Button type="text" disabled={!filtered} onClick={() => change(emptyFilters)}>
            {t("重置")}
          </Button>
        </div>
        {list.isError ? (
          <Alert
            type="error"
            showIcon
            message={list.error.message}
            action={<Button onClick={() => void list.refetch()}>{t("重试")}</Button>}
          />
        ) : (
          <Spin spinning={list.isLoading}>
            <table className={styles.table} aria-label={t("变更申请")}>
              <thead>
                <tr>
                  <th>{t("变更申请")}</th>
                  <th>{t("提交人 / 提交时间")}</th>
                  {showRelation && <th>{t("与我关系")}</th>}
                  <th>{t("审核状态")}</th>
                  <th>{t("审核人 / 审核时间")}</th>
                  <th>{t("操作")}</th>
                </tr>
              </thead>
              <tbody>
                {list.data?.items.map((row) => (
                  <ReviewRow
                    key={row.id}
                    row={row}
                    showRelation={showRelation}
                    onOpen={() => openReview(row.id, organization, "queue")}
                  />
                ))}
              </tbody>
            </table>
            {!total && (
              <div className={styles.empty}>
                {!list.isLoading && (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={filtered ? t("没有符合筛选条件的申请") : t("暂无变更申请")}
                  />
                )}
              </div>
            )}
            {total > 0 && (
              <footer className={styles.footer}>
                <span>{t("共 {{count}} 条", { count: total })}</span>
                <Pagination
                  current={page}
                  pageSize={pageSize}
                  total={total}
                  showSizeChanger={false}
                  hideOnSinglePage
                  responsive
                  onChange={(value) => change({ page: value })}
                />
              </footer>
            )}
          </Spin>
        )}
      </section>
    </main>
  );
}

function ReviewRow({ row, showRelation, onOpen }: { row: Entry; showRelation: boolean; onOpen: () => void }) {
  const pending = row.status === "pending";
  const actionable = pending && row.can_decide;
  const summary = noticeSummary(row);
  const action = actionable ? t("去审核") : t("查看详情");
  return (
    <tr>
      <td className={styles.application}>
        <div className={styles.title}>
          {row.result_unread && <span className={styles.unread} aria-label={t("未读结果")} role="img" />}
          <span>#{row.id}</span>
          <strong>{t(operationName(row.operation))}</strong>
        </div>
        <div className={styles.subject}>{subject(row)}</div>
        <Tooltip title={summary} placement="topLeft">
          <div className={styles.summary}>{summary}</div>
        </Tooltip>
      </td>
      <td className={styles.person}>
        <span className={styles.mobileLabel}>{t("提交人")}</span>
        <span>{row.applicant_name || t("提交人姓名未找到")}</span>
        <time dateTime={row.created_at}>{dayjs(row.created_at).format("YYYY-MM-DD HH:mm")}</time>
      </td>
      {showRelation && (
        <td className={styles.relation}>
          {row.relation === "pending" ? <strong>{t("待我审核")}</strong> : t("我提交的")}
        </td>
      )}
      <td className={styles.status}>
        <span data-status={row.status}>{t(statuses[row.status] ?? row.status)}</span>
      </td>
      <td className={styles.person}>
        <span className={styles.mobileLabel}>{t("审核人")}</span>
        <span>{row.reviewer_name || (pending ? "—" : t("未记录"))}</span>
        {row.decided_at && (
          <time dateTime={row.decided_at}>{dayjs(row.decided_at).format("YYYY-MM-DD HH:mm")}</time>
        )}
      </td>
      <td className={styles.action}>
        <Button type={actionable ? "primary" : "link"} aria-label={action + " #" + row.id} onClick={onOpen}>
          {action}
        </Button>
      </td>
    </tr>
  );
}
