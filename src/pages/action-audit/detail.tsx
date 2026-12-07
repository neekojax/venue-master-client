import { useId, useRef, useState } from "react";
import {
  Alert,
  Button,
  Drawer,
  Empty,
  Pagination,
  Space,
  Spin,
  Switch,
  Typography,
} from "antd";
import { ChevronDown, Database, GitPullRequest } from "lucide-react";
import dayjs from "dayjs";
import { useQuery } from "@tanstack/react-query";
import { fetchGet } from "@/helper/fetchHelper";
import {
  ReviewDetails,
  operationName,
  statuses,
  type Review,
} from "@/pages/reviews/review-details";
import { auditFieldLabel, auditObjectLabel } from "./field-labels";
import { approvedReviewChange, needsPoolSnapshot, poolAccountTitle } from "./pool-account-title";
import { enumValueLabel } from "../reviews/field-values";
import { useSettingsStore } from "@/stores";
import {
  actorLabel,
  kinds,
  useActionChangeSources,
  useAuditPage,
  type ApiRequest,
  type Change,
  type Group,
} from "./model";

const actions: Record<string, string> = {
  create: "新增",
  update: "修改",
  delete: "删除",
};
function fieldValue(object: string, field: string, value: unknown) {
  if (value === undefined) return "未记录";
  if (value === null) return "空值（null）";
  const label = enumValueLabel(object, field, value);
  if (label !== undefined) return label;
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "string") return value === "" ? "空字符串" : value;
  return JSON.stringify(value, null, 2);
}

// 审核单的审计对象 ID 是申请编号。申请内容只从受组织权限保护的脱敏详情接口读取。
function useAuditReview(id: string | undefined) {
  const viewer = localStorage.getItem("user_id");
  const organization = useSettingsStore((s) => s.poolType);
  const valid =
    !!organization &&
    /^[1-9]\d*$/.test(id ?? "");
  const query = useQuery({
    queryKey: [
      "audit-submitted-review",
      viewer,
      organization,
      id,
    ],
    enabled: valid,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }): Promise<Review> =>
      (
        await fetchGet(
          `/reviews/${id}`,
          { organization, include_email: 1 },
          { signal },
        )
      ).data,
  });
  return { query, valid };
}

function SubmittedReview({ change }: { change: Change }) {
  const { query: detail, valid } = useAuditReview(change.object_id);
  return (
    <section className="audit-object">
      <header>
        <Database size={15} />
        <strong>变更申请 #{change.object_id}</strong>
        {detail.isSuccess && (
          <span className="audit-tag">
            {statuses[detail.data.status] || detail.data.status}
          </span>
        )}
      </header>
      <div style={{ padding: "0 12px 12px", overflowX: "auto" }}>
        {!valid ? (
          <Alert
            type="info"
            message="此日志缺少可核对的申请编号或组织，请到变更审核查看申请。"
          />
        ) : detail.isError ? (
          <Alert
            showIcon
            type="error"
            message={detail.error.message}
            action={
              <Button size="small" onClick={() => detail.refetch()}>
                重试
              </Button>
            }
          />
        ) : detail.isPending ? (
          <Spin size="small" />
        ) : (
          <>
            <strong>{operationName(detail.data.operation)}</strong>
            {detail.data.status === "rejected" && detail.data.comment && (
              <Alert
                type="warning"
                message="驳回原因"
                description={detail.data.comment}
              />
            )}
            <ReviewDetails
              row={detail.data}
              fieldLabel={(key) =>
                auditFieldLabel(detail.data.operation.split(".")[0], key)
              }
            />
          </>
        )}
      </div>
    </section>
  );
}
function FieldChanges({
  request,
  focusHeading,
}: {
  request: ApiRequest;
  focusHeading: () => void;
}) {
  const [page, setPage] = useState(1);
  const path = `action-audit/requests/${encodeURIComponent(request.request_id)}/changes`;
  const query = useAuditPage<Change>(path, { page });
  const changes = query.data?.items ?? [];
  const needsSnapshot = changes.some(needsPoolSnapshot);
  const pageReview = approvedReviewChange(changes);
  const lastPage = Math.max(1, Math.ceil((query.data?.total ?? 0) / 50));
  // 批准时先写业务数据，最后更新审核单。大批量操作的审核单可能在末页。
  const tail = useAuditPage<Change>(path, { page: lastPage }, {
    enabled: needsSnapshot && !pageReview && lastPage !== page,
  });
  const review = pageReview ?? approvedReviewChange(tail.data?.items ?? []);
  const { query: snapshot } = useAuditReview(needsSnapshot ? review?.object_id : undefined);
  if (query.isError)
    return (
      <Alert
        type="error"
        showIcon
        message={query.error.message}
        action={
          <Button size="small" onClick={() => query.refetch()}>
            重试
          </Button>
        }
      />
    );
  if (query.isPending) return <Spin size="small" />;
  if (!changes.length)
    return <p className="audit-note">此请求没有已记录的数据变更</p>;
  return (
    <div className="audit-changes">
      {changes.map((change) => {
        const fields = Object.entries({
          ...change.fields,
          ...change.person_fields,
        });
        const poolTitle = poolAccountTitle(change, snapshot.data);
        const record = (
          <section key={change.id} className="audit-object">
            <header>
              <Database size={15} />
              {poolTitle ? (
                <strong title={`矿池账户 #${change.object_id}`}>{poolTitle}</strong>
              ) : (
                <strong>
                  {auditObjectLabel(change.object_type)}{" "}
                  {change.object_label || <code>#{change.object_id}</code>}
                </strong>
              )}
              <span className="audit-tag">
                {actions[change.action] ?? change.action}
              </span>
            </header>
            {fields.length ? (
              <table className="audit-diff">
                <thead>
                  <tr>
                    <th>字段</th>
                    <th>变更前</th>
                    <th>变更后</th>
                  </tr>
                </thead>
                <tbody>
                  {fields.map(([name, values]) => (
                    <tr key={name}>
                      <th scope="row" title={name}>
                        {auditFieldLabel(change.object_type, name)}
                      </th>
                      <td>
                        <pre>
                          {change.action === "create" && values.old == null
                            ? "记录尚未创建"
                            : fieldValue(change.object_type, name, values.old)}
                        </pre>
                      </td>
                      <td>
                        <pre>
                          {change.action === "delete" && values.new == null
                            ? "记录已删除"
                            : fieldValue(change.object_type, name, values.new)}
                        </pre>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="audit-note">此条变更没有字段明细</p>
            )}
          </section>
        );
        if (
          change.object_type === "lakego_change_reviews" &&
          change.action === "create"
        ) {
          return (
            <div key={change.id}>
              <SubmittedReview change={change} />
              <details>
                <summary style={{ cursor: "pointer" }}>审核单字段</summary>
                {record}
              </details>
            </div>
          );
        }
        return record;
      })}
      {query.data.total > 50 && (
        <Pagination
          size="small"
          current={page}
          pageSize={50}
          total={query.data.total}
          showSizeChanger={false}
          onChange={(next) => {
            focusHeading();
            setPage(next);
          }}
        />
      )}
    </div>
  );
}

function ActionChanges({ group }: { group: Group }) {
  const sources = useActionChangeSources(group);
  const heading = useRef<HTMLHeadingElement>(null);
  const [page, setPage] = useState(1);
  const requests = sources.data ?? [];
  const pageSize = 10;
  const current = Math.min(
    page,
    Math.max(1, Math.ceil(requests.length / pageSize)),
  );
  // A legacy, unclassified action can still have recorded row changes.
  if (
    group.operation_category === "other" &&
    sources.isSuccess &&
    !requests.length
  )
    return null;
  return (
    <section className="audit-action-changes" aria-label="字段变更">
      <div className="audit-requests-title">
        <h3 ref={heading} tabIndex={-1}>
          <Database size={17} aria-hidden />
          字段变更
        </h3>
      </div>
      {sources.isError ? (
        <Alert
          type="error"
          showIcon
          message={sources.error.message}
          action={
            <Button size="small" onClick={() => sources.refetch()}>
              重试
            </Button>
          }
        />
      ) : sources.isPending ? (
        <Spin size="small" />
      ) : requests.length ? (
        requests
          .slice((current - 1) * pageSize, current * pageSize)
          .map((r) => (
            <div key={r.request_id}>
              {requests.length > 1 && <strong>{r.operation || r.route}</strong>}
              {r.change_note || r.status === 0 ? (
                <p className="audit-note">
                  {r.change_note || "请求尚未完成，字段变更待确认"}
                </p>
              ) : (
                <FieldChanges
                  request={r}
                  focusHeading={() => heading.current?.focus()}
                />
              )}
            </div>
          ))
      ) : (
        <p className="audit-note">本次操作没有已记录的字段差异</p>
      )}
      {requests.length > pageSize && (
        <Pagination
          size="small"
          current={current}
          pageSize={pageSize}
          total={requests.length}
          showSizeChanger={false}
          showTotal={(n) => `共 ${n} 个涉及请求`}
          onChange={(next) => {
            setPage(next);
            heading.current?.focus();
          }}
        />
      )}
    </section>
  );
}

function RequestItem({
  request: r,
  open,
  toggle,
}: {
  request: ApiRequest;
  open: boolean;
  toggle: () => void;
}) {
  const toggleRef = useRef<HTMLButtonElement>(null);
  const pending = r.status === 0;
  let count = "展开查询变更";
  if (r.change_note) count = "变更未采集";
  else if (r.change_count != null)
    count = r.change_count ? `${r.change_count} 条变更` : "无已记录变更";
  return (
    <li className="audit-request">
      <button
        ref={toggleRef}
        className="audit-request-toggle"
        type="button"
        aria-expanded={open}
        onClick={toggle}
      >
        <div className="audit-request-main">
          <strong>{r.operation || r.route}</strong>
          <span className="audit-route">
            <b>{r.method}</b>
            <code>{r.route}</code>
          </span>
        </div>
        <div className="audit-request-state">
          <span
            className={
              "audit-status " +
              (pending ? "waiting" : r.success ? "ok" : "failed")
            }
          >
            {pending
              ? "待完成"
              : `${r.success ? "成功" : "失败"} · ${r.status}`}
          </span>
          <span className={r.change_count ? "audit-has-changes" : ""}>
            {count}
          </span>
        </div>
        <ChevronDown
          aria-hidden
          size={15}
          className={open ? "audit-open-chevron" : ""}
        />
      </button>
      {open && (
        <div className="audit-request-body">
          <div className="audit-request-meta">
            <span>
              请求时间 <time>{dayjs(r.started_at).format("HH:mm:ss.SSS")}</time>
            </span>
            {!pending && (
              <span>
                耗时 <b>{r.duration_ms} ms</b>
              </span>
            )}
            <span>
              请求 ID <code>{r.request_id}</code>
            </span>
          </div>
          {r.change_note ? (
            <p className="audit-note">{r.change_note}</p>
          ) : r.change_count === 0 ? (
            <p className="audit-note">此请求没有已记录的数据变更</p>
          ) : (
            <FieldChanges
              request={r}
              focusHeading={() => toggleRef.current?.focus()}
            />
          )}
        </div>
      )}
    </li>
  );
}

export function DetailDrawer({
  group,
  onClose,
}: {
  group: Group;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const requestsId = useId();
  const requestsTitle = useRef<HTMLHeadingElement>(null);
  const [chosen, setChosen] = useState<string[]>();
  const query = useAuditPage<ApiRequest>(
    `action-audit/groups/${encodeURIComponent(group.action_id)}`,
    { actor: group.actor, page },
    { enabled: requestsOpen },
  );
  const rows = query.data?.items ?? [];
  const showChanges =
    group.operation_category === "change" ||
    group.operation_category === "other";
  const expanded =
    chosen ??
    (showChanges
      ? []
      : rows.filter((r) => (r.change_count ?? 0) > 0).map((r) => r.request_id));
  const allExpanded =
    rows.length > 0 && rows.every((r) => expanded.includes(r.request_id));
  return (
    <Drawer
      open
      onClose={onClose}
      width="min(100vw, 820px)"
      rootClassName="audit-drawer audit-surface"
      title="操作详情"
    >
      <div className="audit-detail-header">
        <span className="audit-tag">{kinds[group.kind] || group.kind}</span>
        <h2>{group.operation}</h2>
        {group.description && <p>{group.description}</p>}
      </div>
      <dl className="audit-info">
        <div>
          <dt>操作人</dt>
          <dd>
            {actorLabel(group)}
            {group.actor_email && group.actor_email !== actorLabel(group) && (
              <small>{group.actor_email}</small>
            )}
          </dd>
        </div>
        <div>
          <dt>开始时间</dt>
          <dd>{dayjs(group.started_at).format("YYYY-MM-DD HH:mm:ss")}</dd>
        </div>
        <div>
          <dt>页面</dt>
          <dd>
            <code>{group.page || "—"}</code>
          </dd>
        </div>
        <div>
          <dt>动作 ID</dt>
          <dd>
            <Typography.Text
              className="audit-id"
              copyable={{ text: group.action_id }}
            >
              {group.action_id}
            </Typography.Text>
          </dd>
        </div>
      </dl>
      {showChanges && <ActionChanges group={group} />}
      <div className="audit-requests-title">
        <h3 ref={requestsTitle} tabIndex={-1}>
          <GitPullRequest size={17} />
          关联请求 <span>{query.data?.total ?? group.requests}</span>
        </h3>
        <Space size={8}>
          {requestsOpen && rows.length > 0 && (
            <Button
              size="small"
              type="text"
              onClick={() =>
                setChosen(allExpanded ? [] : rows.map((r) => r.request_id))
              }
            >
              {allExpanded ? "收起本页明细" : "展开本页明细"}
            </Button>
          )}
          <Switch
            aria-label="显示关联请求"
            aria-controls={requestsOpen ? requestsId : undefined}
            checkedChildren="已展开"
            unCheckedChildren="已收起"
            checked={requestsOpen}
            onChange={setRequestsOpen}
          />
        </Space>
      </div>
      {requestsOpen && (
        <div id={requestsId}>
          {query.isError ? (
            <Alert
              showIcon
              type="error"
              message={query.error.message}
              action={
                <Button size="small" onClick={() => query.refetch()}>
                  重试
                </Button>
              }
            />
          ) : query.isPending ? (
            <Spin size="small" />
          ) : rows.length ? (
            <ol className="audit-requests">
              {rows.map((r) => (
                <RequestItem
                  key={r.request_id}
                  request={r}
                  open={expanded.includes(r.request_id)}
                  toggle={() =>
                    setChosen(
                      expanded.includes(r.request_id)
                        ? expanded.filter((id) => id !== r.request_id)
                        : [...expanded, r.request_id],
                    )
                  }
                />
              ))}
            </ol>
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="没有可查看的请求"
            />
          )}
          {(query.data?.total ?? 0) > 50 && (
            <Pagination
              className="audit-detail-pages"
              size="small"
              current={page}
              pageSize={50}
              total={query.data?.total}
              showSizeChanger={false}
              onChange={(next) => {
                setPage(next);
                setChosen(undefined);
                requestsTitle.current?.focus();
              }}
            />
          )}
        </div>
      )}
    </Drawer>
  );
}
