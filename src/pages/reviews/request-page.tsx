import { useState } from "react";
import { Link, matchPath, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeftOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Input, message, Space, Spin, Tag, Typography } from "antd";
import { ReviewDetails } from "./review-details";
import { operationName, relatedPage, type Review, statuses, subject } from "./review-presentation";
import { ROUTE_PATHS } from "@/constants/common";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";

import { fetchGet, fetchPost } from "@/helper/fetchHelper";
import { t } from "@/locales";

type Detail = Review & { can_decide: boolean };

export default function RequestPage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const { organization } = useOrganizationPermissions();
  const scope = params.get("organization") || organization;
  return (
    <RequestView
      key={JSON.stringify([organization, scope, id])}
      id={id}
      scope={scope}
      current={organization}
    />
  );
}

function RequestView({ id, scope, current }: { id: string; scope: string; current: string }) {
  const actor = localStorage.getItem("user_id") || "";
  const navigate = useNavigate();
  const { state } = useLocation();
  const client = useQueryClient();
  const [comment, setComment] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [finished, setFinished] = useState(false);
  const routes = (localStorage.getItem("permission_routes") || "").split(",").filter(Boolean);
  const returnToSource = () => {
    if (state?.reviewFrom) navigate(-1);
    else
      navigate(routes.includes(ROUTE_PATHS.reviews) ? ROUTE_PATHS.reviews : ROUTE_PATHS.landing, {
        replace: true,
      });
  };
  const validScope = !!current && (scope === current || scope === "PLATFORM");
  const validID = /^[1-9]\d*$/.test(id);
  const detail = useQuery({
    queryKey: ["review-detail", actor, current, scope, id],
    enabled: !!actor && validID && validScope,
    queryFn: async (): Promise<Detail> => (await fetchGet("/reviews/" + id, { organization: scope })).data,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
  });
  const refreshLists = () => {
    void client.invalidateQueries({ queryKey: ["reviews", actor] });
    void client.invalidateQueries({ queryKey: ["review-notifications", actor] });
  };
  const decide = useMutation({
    mutationFn: (status: "approved" | "rejected") =>
      fetchPost("/reviews/" + id + "/decision", { status, comment: comment.trim() }),
    onSuccess: () => {
      setFinished(true);
      refreshLists();
      void detail.refetch();
      message.success("审核结果已保存");
      if (state?.reviewFrom === "queue") returnToSource();
    },
    onError: (err: Error) => {
      message.error(err.message);
      refreshLists();
      void detail.refetch();
    },
  });
  const row = detail.data;
  const related = row && relatedPage(row, scope);
  return (
    <main className="mx-auto w-full max-w-5xl bg-white p-4 sm:p-6">
      <Button
        type="link"
        icon={<ArrowLeftOutlined />}
        style={{ paddingInlineStart: 0 }}
        onClick={returnToSource}
      >
        {state?.reviewFrom === "queue" ? "返回审核列表" : "返回"}
      </Button>
      {!validID || !validScope ? (
        <Alert type="warning" message={!validID ? "申请编号无效" : "请切换到申请所属组织后再查看"} />
      ) : detail.isError ? (
        <Alert
          type="warning"
          showIcon
          message={detail.error.message}
          action={<Button onClick={() => void detail.refetch()}>重试</Button>}
        />
      ) : !row || !detail.isFetchedAfterMount ? (
        <Spin />
      ) : (
        <>
          <header className="mb-4 mt-2">
            <Space wrap>
              <Typography.Title level={3} style={{ margin: 0 }}>
                {operationName(row.operation)}
              </Typography.Title>
              <Tag color={{ pending: "processing", rejected: "error", approved: "success" }[row.status]}>
                {statuses[row.status]}
              </Tag>
            </Space>
            <div className="mt-1 text-base">{subject(row)}</div>
            <Typography.Text type="secondary">
              {row.applicant_name || "提交人姓名未找到"} 提交 · {new Date(row.created_at).toLocaleString()} ·
              申请 #{row.id}
            </Typography.Text>
          </header>
          {row.status === "rejected" && (
            <Alert
              className="mb-4"
              type="warning"
              showIcon
              message="驳回原因"
              description={row.comment || "未记录"}
            />
          )}
          <ReviewDetails row={row} readInOrganization={scope} />
          {related && routes.some((pattern) => matchPath(pattern, related.path)) && (
            <Link to={{ pathname: related.path, search: related.search }}>{t(related.label)}</Link>
          )}
          {row.can_decide && row.status === "pending" && !finished && (
            <section className="mt-5 border-t pt-4">
              <label htmlFor="review-comment">{rejecting ? "驳回原因（必填）" : "审核意见（选填）"}</label>
              <Input.TextArea
                id="review-comment"
                className="mb-3 mt-1"
                rows={2}
                maxLength={1000}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
              <Space wrap>
                {rejecting ? (
                  <>
                    <Button
                      danger
                      type="primary"
                      disabled={!comment.trim() || decide.isPending}
                      onClick={() => decide.mutate("rejected")}
                    >
                      确认驳回
                    </Button>
                    <Button disabled={decide.isPending} onClick={() => setRejecting(false)}>
                      取消
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="primary"
                      disabled={decide.isPending}
                      onClick={() => decide.mutate("approved")}
                    >
                      批准变更
                    </Button>
                    <Button
                      danger
                      disabled={decide.isPending}
                      onClick={() => {
                        setRejecting(true);
                        document.getElementById("review-comment")?.focus();
                      }}
                    >
                      驳回
                    </Button>
                  </>
                )}
              </Space>
            </section>
          )}
        </>
      )}
    </main>
  );
}
