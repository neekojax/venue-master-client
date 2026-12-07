import { useCallback, useState } from "react";
import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Drawer, message, Modal, Space, Table, Tag } from "antd";
import { type Review, ReviewSummary, statuses } from "./review-details";
import { useOpenReview } from "./review-navigation";
import { changeSummary, differences, operationName, subject } from "./review-presentation";
import { useSelector, useSettingsStore } from "@/stores";

import { fetchGet } from "@/helper/fetchHelper";

type SubmissionModule =
  | "venue"
  | "mining-account"
  | "pool-change"
  | "asset-pool-record"
  | "assignment"
  | "role-access";
type Scope = { module: SubmissionModule; organization: string; poolId?: string };
type SubmissionPage = { items: Review[]; total: number };

// 使用服务端保存的快照展示本次回执，操作人可以留在当前页面，也可以打开完整明细。
function ReceiptSummary({ id, org, client }: { id: number; org: string; client: QueryClient }) {
  const actor = localStorage.getItem("user_id") ?? "";
  const detail = useQuery(
    {
      queryKey: ["review-detail", actor, org, org, String(id)],
      queryFn: async ({ signal }): Promise<Review> =>
        (await fetchGet("/reviews/" + id, { organization: org }, { signal })).data,
      retry: false,
    },
    client,
  );
  const row = detail.data;
  if (!row) return null;
  const changes = differences(row);
  const summary =
    row.operation.endsWith(".update") && changes.length
      ? changes.length <= 2
        ? changes.map((change) => changeSummary([change])).join("，")
        : changes
            .slice(0, 2)
            .map((change) => change.field)
            .join("、") +
          "等 " +
          changes.length +
          " 项变更"
      : subject(row);
  return (
    <div className="text-sm text-slate-600">
      {operationName(row.operation)} · {summary}
    </div>
  );
}

export function useSubmissionReceipt(scope?: string) {
  const client = useQueryClient();
  const openReview = useOpenReview();
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const org = scope ?? poolType;
  return useCallback(
    (id: number) => {
      if (id) {
        const key = "submission-" + id;
        message.success({
          key,
          duration: 9,
          content: (
            <div className="inline-block text-left align-middle">
              <Space>
                <strong>申请 #{id} 已提交，等待审核</strong>
                <Button
                  type="link"
                  size="small"
                  onClick={() => {
                    message.destroy(key);
                    openReview(id, org, "history");
                  }}
                >
                  查看申请明细
                </Button>
              </Space>
              <ReceiptSummary id={id} org={org} client={client} />
            </div>
          ),
        });
      } else {
        message.success("申请已提交，等待审核");
      }
      void client.invalidateQueries({ queryKey: ["reviews"] });
      void client.invalidateQueries({ queryKey: ["review-notifications"] });
    },
    [client, openReview, org],
  );
}

function statusTag(status: string) {
  const colors: Record<string, string> = { pending: "gold", approved: "green", rejected: "red" };
  return <Tag color={colors[status]}>{statuses[status] ?? status}</Tag>;
}

export default function MySubmissions(scope: Scope) {
  const actor = localStorage.getItem("user_id") ?? "";
  return (
    <SubmissionList
      key={JSON.stringify([actor, scope.organization, scope.module, scope.poolId])}
      {...scope}
      actor={actor}
    />
  );
}

type HistoryScope = Omit<Scope, "module"> & { module: SubmissionModule | "business"; actor: string };
function submissionsQuery({ actor, organization, module, poolId }: HistoryScope, n: number) {
  return {
    queryKey: ["reviews", actor, organization, "mine", module, poolId, n],
    queryFn: async (): Promise<SubmissionPage> => {
      const result = await fetchGet("/reviews", { organization, view: "mine", module, poolId, page: n });
      return result.data;
    },
    refetchOnWindowFocus: true,
  };
}

function SubmissionList(scope: Scope & { actor: string }) {
  const [open, setOpen] = useState(false);
  const latest = useQuery(submissionsQuery(scope, 1));
  const last = latest.data?.items[0];
  return (
    <div className="mb-3">
      <Space wrap>
        <Button size="small" onClick={() => setOpen(true)}>
          我提交的变更
        </Button>
        {last && (
          <Space wrap aria-live="polite">
            <span>最近申请 #{last.id}</span>
            <ReviewSummary row={last} />
            {statusTag(last.status)}
          </Space>
        )}
        {latest.isError && !open && (
          <Button type="link" size="small" onClick={() => void latest.refetch()}>
            申请加载失败，重试
          </Button>
        )}
      </Space>
      {open && <SubmissionHistory {...scope} onClose={() => setOpen(false)} />}
    </div>
  );
}

// 仅在打开历史时读取申请。通知角标和已读状态独立于本人历史。
export function SubmissionHistory({ onClose, ...scope }: HistoryScope & { onClose: () => void }) {
  const [page, setPage] = useState(1);
  const openReview = useOpenReview();
  const history = useQuery(submissionsQuery(scope, page));
  const refresh = <Button onClick={() => void history.refetch()}>刷新</Button>;
  const content = (
    <>
      {history.isError && <Alert type="error" showIcon message={history.error.message} />}
      <Table<Review>
        size="small"
        rowKey="id"
        loading={history.isFetching}
        dataSource={history.data?.items ?? []}
        locale={{ emptyText: "暂无本人提交的变更" }}
        pagination={{
          current: page,
          pageSize: 20,
          total: history.data?.total ?? 0,
          showSizeChanger: false,
          onChange: setPage,
        }}
        columns={[
          { title: "变更内容", render: (_, row) => <ReviewSummary row={row} /> },
          { title: "申请编号", dataIndex: "id", render: (id) => "#" + id },
          { title: "提交人", render: (_, row) => row.applicant_name || "提交人姓名未找到" },
          { title: "状态", dataIndex: "status", render: statusTag },
          { title: "提交时间", dataIndex: "created_at", render: (v: string) => new Date(v).toLocaleString() },
          {
            title: "操作",
            render: (_, row) => (
              <Button
                type="link"
                onClick={() => {
                  onClose();
                  openReview(row.id, scope.organization, "history");
                }}
              >
                查看明细
              </Button>
            ),
          },
        ]}
      />
    </>
  );
  if (scope.module === "business") {
    return (
      <Modal open title="我提交的变更" width="min(920px, 95vw)" onCancel={onClose} footer={null}>
        {content}
      </Modal>
    );
  }
  return (
    <Drawer open title="我提交的变更" width="min(920px, 100vw)" onClose={onClose} extra={refresh}>
      {content}
    </Drawer>
  );
}
