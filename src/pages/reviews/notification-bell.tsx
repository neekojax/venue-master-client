import { useEffect, useId, useRef, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { BellOutlined, CloseOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Badge, Button, Empty, Pagination, Popover, Spin, Tag, Typography } from "antd";
import { SubmissionHistory } from "./my-submissions";
import { operationName, type Review, statuses } from "./review-details";
import { reviewPath, useOpenReview } from "./review-navigation";
import { noticeSummary, subject } from "./review-presentation";
import { ROUTE_PATHS } from "@/constants/common";

import styles from "./notification-bell.module.css";

import { fetchGet } from "@/helper/fetchHelper";

type Kind = "pending" | "result";
type Inbox = {
  categories: Kind[];
  pending: number;
  unread: number;
  items: Review[];
  groups: Partial<Record<Kind, Review[]>>;
};
const noticeTime = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });

export function ReviewBell({ actor, organization }: { actor: string; organization: string }) {
  const [open, setOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const [page, setPage] = useState(1);
  const panelId = useId();
  const bellRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const openReview = useOpenReview();
  const requestedKind = open ? (kind ?? "recent") : null;
  const inbox = useQuery({
    queryKey: [
      "review-notifications",
      actor,
      organization,
      requestedKind ?? "counts",
      requestedKind ? page : 1,
    ],
    enabled: Boolean(organization),
    queryFn: async (): Promise<Inbox> =>
      (
        await fetchGet("/reviews/notifications", {
          organization,
          ...(requestedKind ? { kind: requestedKind, page } : {}),
        })
      ).data,
    // 同一组织切换分类时保留标题和计数；列表只展示本次请求的记录。
    placeholderData: (previous) => previous && { ...previous, items: [] },
    refetchInterval: (query) => (query.state.data?.categories?.length ? 60_000 : false),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: "always",
    staleTime: 0,
  });
  const data = inbox.data;
  const categoryCount = kind === "pending" ? data?.pending : data?.unread;
  useEffect(() => {
    if (open && kind && !inbox.isPlaceholderData && categoryCount !== undefined) {
      const last = Math.max(1, Math.ceil(categoryCount / 10));
      if (page > last) setPage(last);
    }
  }, [open, kind, page, inbox.isPlaceholderData, categoryCount]);
  const categories = data?.categories ?? [];
  const counts = { pending: data?.pending ?? 0, result: data?.unread ?? 0 };
  const labels = { pending: "待我审核", result: "申请结果" };
  const visible = kind ? categories.filter((c) => c === kind) : categories.filter((c) => counts[c] > 0);
  const selectKind = (next: Kind | null) => {
    setKind(next);
    setPage(1);
  };
  const openNotice = (item: Review) => {
    setOpen(false);
    openReview(item.id, organization, "notice");
  };
  function changeOpen(next: boolean) {
    setOpen(next);
    if (next) {
      selectKind(null);
    }
  }
  function dismiss() {
    setOpen(false);
    bellRef.current?.focus();
  }
  const loading = Boolean(organization) && (inbox.isPending || inbox.isPlaceholderData);
  const panel = (
    <section
      id={panelId}
      role="dialog"
      aria-labelledby={`${panelId}-title`}
      ref={panelRef}
      tabIndex={-1}
      className={styles.panel}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          dismiss();
        }
      }}
    >
      <header className={styles.header}>
        <h2 id={`${panelId}-title`}>通知中心</h2>
        <Button
          type="text"
          shape="circle"
          aria-label="关闭通知中心"
          icon={<CloseOutlined />}
          onClick={dismiss}
        />
      </header>
      {kind && (
        <div className={styles.groupHead}>
          <Button type="link" size="small" onClick={() => selectKind(null)}>
            返回全部通知
          </Button>
        </div>
      )}
      <div className={styles.body} aria-busy={loading && !inbox.isError}>
        {inbox.isError ? (
          <Alert
            type="error"
            message="通知加载失败"
            action={
              <Button size="small" onClick={() => void inbox.refetch()}>
                重试
              </Button>
            }
          />
        ) : loading ? (
          <div className={styles.state}>
            <Spin />
          </div>
        ) : !visible.length ? (
          <div className={styles.state}>
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无新通知" />
          </div>
        ) : (
          visible.map((category) => {
            const items = kind ? (data?.items ?? []) : (data?.groups?.[category] ?? []);
            return (
              <section key={category} aria-label={labels[category]}>
                <div className={styles.groupHead}>
                  <strong>
                    {labels[category]}（{counts[category]}）
                  </strong>
                  {!kind && counts[category] > items.length && (
                    <Button size="small" type="link" onClick={() => selectKind(category)}>
                      查看全部
                    </Button>
                  )}
                </div>
                {items.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无通知" />}
                <ul className={styles.list}>
                  {items.map((item) => {
                    const timestamp = item.decided_at ?? item.created_at;
                    return (
                      <li key={item.id}>
                        <Button block type="text" className={styles.notice} onClick={() => openNotice(item)}>
                          <span className={styles.row}>
                            <strong>
                              {operationName(item.operation)} · {subject(item)}
                            </strong>
                            <Tag
                              bordered={false}
                              color={
                                item.status === "rejected"
                                  ? "error"
                                  : item.status === "approved"
                                    ? "success"
                                    : "processing"
                              }
                            >
                              {statuses[item.status]}
                            </Tag>
                          </span>
                          <span className={styles.summary}>{noticeSummary(item)}</span>
                          {item.status === "rejected" && item.comment && (
                            <span className={styles.reason}>驳回原因：{item.comment}</span>
                          )}
                          <Typography.Text type="secondary" className={styles.row}>
                            <span>
                              {category === "pending"
                                ? (item.applicant_name || "经办人") + "提交"
                                : (item.reviewer_name || "审核员") + "审核"}
                            </span>
                            <time dateTime={timestamp}>{noticeTime.format(new Date(timestamp))}</time>
                          </Typography.Text>
                        </Button>
                      </li>
                    );
                  })}
                </ul>
                {kind && counts[category] > 10 && (
                  <div className={styles.footer}>
                    <Pagination
                      size="small"
                      current={page}
                      total={counts[category]}
                      pageSize={10}
                      showSizeChanger={false}
                      onChange={setPage}
                    />
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>
      {categories.includes("result") && (
        <div className={styles.footer}>
          <Button
            type="link"
            onClick={() => {
              setOpen(false);
              if (
                (localStorage.getItem("permission_routes") || "").split(",").includes(ROUTE_PATHS.reviews)
              ) {
                navigate(ROUTE_PATHS.reviews + "?view=mine");
              } else {
                setHistoryOpen(true);
              }
            }}
          >
            我提交的变更
          </Button>
        </div>
      )}
    </section>
  );
  return (
    <>
      <Badge count={data ? data.pending + data.unread : 0} size="small">
        <Popover
          trigger="click"
          placement="bottom"
          open={open}
          onOpenChange={changeOpen}
          content={panel}
          destroyOnHidden
          afterOpenChange={(visible) => {
            if (visible) panelRef.current?.focus({ preventScroll: true });
          }}
          styles={{ root: { width: "min(392px, calc(100vw - 24px))" }, body: { padding: 0 } }}
        >
          <Button
            ref={bellRef}
            type="text"
            shape="circle"
            icon={<BellOutlined />}
            title="通知中心"
            aria-label="通知中心"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
          />
        </Popover>
      </Badge>
      {historyOpen && categories.includes("result") && (
        <SubmissionHistory
          actor={actor}
          organization={organization}
          module="business"
          onClose={() => {
            setHistoryOpen(false);
            bellRef.current?.focus();
          }}
        />
      )}
    </>
  );
}

// 旧版通知的书签保留原组织，统一转入独立详情页。
export function LegacyReviewLink() {
  const [params] = useSearchParams();
  const id = params.get("reviewId");
  const org = params.get("reviewOrg");
  if (!id || !/^[1-9]\d*$/.test(id) || !org) return null;
  return <Navigate replace to={reviewPath(id, org)} />;
}
