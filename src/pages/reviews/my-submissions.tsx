import { useCallback, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Drawer, message, Modal, Space, Table, Tag } from "antd";
import { type Review, ReviewSummary, statuses } from "./review-details";
import { useOpenReview } from "./review-navigation";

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

// 提交成功后立即刷新本人申请，审批前正式业务列表继续使用服务端的生效值。
export function useSubmissionReceipt() {
  const client = useQueryClient();
  return useCallback(
    (id: number) => {
      message.success(id ? `申请 #${id} 已提交，等待审核` : "申请已提交，等待审核");
      void client.invalidateQueries({ queryKey: ["reviews"] });
      void client.invalidateQueries({ queryKey: ["review-notifications"] });
    },
    [client],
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
