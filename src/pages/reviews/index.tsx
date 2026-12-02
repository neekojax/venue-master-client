import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Spin, Table, Tabs, Typography } from "antd";
import { type Review, ReviewSummary, statuses } from "./review-details";
import { useOpenReview } from "./review-navigation";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";

import { fetchGet } from "@/helper/fetchHelper";

export default function Reviews() {
  const { organization, allows, isPending, error } = useOrganizationPermissions();
  if (isPending) return <Spin className="m-6" />;
  if (error)
    return <Alert type="error" showIcon message="读取当前组织权限失败" description={error.message} />;
  return (
    <Workspace
      key={organization}
      organization={organization}
      canReview={allows("change-review:decide")}
      canReadHistory={allows("audit:read")}
    />
  );
}
function Workspace({
  organization,
  canReview,
  canReadHistory,
}: {
  organization: string;
  canReview: boolean;
  canReadHistory: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const openReview = useOpenReview();
  const tabs = [
    ...(canReview ? [{ key: "pending", label: "待我审核" }] : []),
    { key: "mine", label: "我提交的" },
    ...(canReadHistory ? [{ key: "history", label: "审核记录" }] : []),
  ];
  const view = tabs.find((tab) => tab.key === params.get("view"))?.key ?? tabs[0].key;
  const pageNumber = Number(params.get("page"));
  const page = Number.isSafeInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;
  // 标签与分页进入 URL，审核后返回列表时保留原位置。默认值随当前组织权限加载而更新。
  const selectList = (nextView: string, nextPage = 1) => {
    const next = new URLSearchParams({ view: nextView });
    if (nextPage > 1) next.set("page", String(nextPage));
    setParams(next, { replace: true });
  };
  const list = useQuery({
    queryKey: ["reviews", localStorage.getItem("user_id"), organization, view, page],
    enabled: !!organization,
    queryFn: async () => {
      const r = await fetchGet("/reviews", { organization, view, page });
      return r.data as { items: Review[]; total: number };
    },
  });
  return (
    <main className="bg-white p-6">
      <Typography.Title level={3}>变更审核</Typography.Title>
      <Tabs activeKey={view} items={tabs} onChange={(key) => selectList(key)} />
      {list.isError && <Alert type="error" message={list.error.message} />}
      <Table
        rowKey="id"
        loading={list.isFetching}
        dataSource={list.data?.items ?? []}
        pagination={{
          current: page,
          pageSize: 20,
          total: list.data?.total ?? 0,
          showSizeChanger: false,
          onChange: (nextPage) => selectList(view, nextPage),
        }}
        columns={[
          { title: "变更内容", render: (_, r: Review) => <ReviewSummary row={r} /> },
          { title: "申请编号", dataIndex: "id", render: (id) => "#" + id },
          { title: "提交人", render: (_, r: Review) => r.applicant_name || "提交人姓名未找到" },
          { title: "状态", dataIndex: "status", render: (v: string) => statuses[v] ?? v },
          { title: "提交时间", dataIndex: "created_at", render: (v: string) => new Date(v).toLocaleString() },
          {
            title: "操作",
            render: (_, r: Review) => (
              <Button type="link" onClick={() => openReview(r.id, organization, "queue")}>
                查看明细
              </Button>
            ),
          },
        ]}
      />
    </main>
  );
}
