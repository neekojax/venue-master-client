import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Table,
  Tag,
} from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { fetchTransfers, removeTransfer, submitTransfer } from "../api";
import { useMiningPoolList } from "../hook";
import type { MiningPool, TransferRule } from "../type";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";

import { t } from "@/locales";
import { useSubmissionReceipt } from "@/pages/reviews/my-submissions";
import { useOpenReview } from "@/pages/reviews/review-navigation";
import { operationName } from "@/pages/reviews/review-presentation";
import { usePendingSubmissions } from "@/pages/reviews/use-pending-submissions";

const dateProps = {
  getValueProps: (v?: string) => ({ value: v ? dayjs(v) : null }),
  normalize: (v: Dayjs | null) => v?.format("YYYY-MM-DD") ?? "",
};

export function TransferFields({
  organization,
  venueId,
  targetId,
  locked = false,
}: {
  organization: string;
  venueId?: number;
  targetId?: number;
  locked?: boolean;
}) {
  const { data, isLoading } = useMiningPoolList(organization, "主矿池");
  const pools: MiningPool[] = data?.data ?? [];
  const sources = pools.filter(
    (p) =>
      p.pool_type === organization &&
      Number(p.venue_id) === Number(venueId) &&
      (targetId === undefined
        ? Number(p.owner_type) === 1
        : Number(p.id) !== targetId && [0, 1, 2].includes(Number(p.owner_type))),
  );
  return (
    <>
      <div className="record-form-grid">
        <Form.Item
          name="source_pool_id"
          label={t("来源子账户")}
          rules={[
            { required: true, message: t("请选择来源子账户") },
            {
              validator: (_, value) =>
                !value || sources.some((p) => Number(p.id) === value)
                  ? Promise.resolve()
                  : Promise.reject(new Error(t("请重新选择当前场地的来源账户"))),
            },
          ]}
        >
          <Select
            showSearch
            optionFilterProp="label"
            loading={isLoading}
            disabled={locked || !venueId}
            placeholder={targetId === undefined ? t("请选择同场地客户账户") : t("请选择来源子账户")}
            options={sources.map((p) => ({ value: Number(p.id), label: p.pool_name }))}
          />
        </Form.Item>
        <Form.Item name="transfer_ratio" label={t("转入比例")} rules={[{ required: true }]}>
          <InputNumber addonAfter="%" min={0.0001} max={100} precision={4} style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item name="start_time" label={t("生效日期")} rules={[{ required: true }]} {...dateProps}>
          <DatePicker style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item
          name="end_time"
          label={t("结束日期")}
          dependencies={["start_time"]}
          {...dateProps}
          rules={[
            ({ getFieldValue }) => ({
              validator: (_, day) =>
                !day || day >= getFieldValue("start_time")
                  ? Promise.resolve()
                  : Promise.reject(new Error(t("结束日期不得早于开始日期"))),
            }),
          ]}
        >
          <DatePicker style={{ width: "100%" }} placeholder={t("长期有效")} />
        </Form.Item>
      </div>
      <div className="text-xs text-gray-500">
        {targetId === undefined
          ? t("主备链接共用比例，含起止日。借用的理论台数与算力仅用于明细，不重复计入场地。")
          : t(
              "含起止日。转入期间按来源账户当日的理论算力和托管台数乘以比例计算，其他日期沿用本账户的算力变更。",
            )}
      </div>
    </>
  );
}

export function TransferHistory({ account }: { account: MiningPool }) {
  const id = Number(account.id);
  const dedicated = Number(account.owner_type) === 3;
  const { data, isLoading, error } = useQuery({
    queryKey: ["transfer-records", account.pool_type, id],
    queryFn: () => fetchTransfers(id),
  });
  const records: TransferRule[] = data?.data ?? [];
  const received = records.filter((rule) => Number(rule.target_pool_id) === id);
  const incoming = dedicated || received.length > 0;
  const { allows } = useOrganizationPermissions();
  const manage = incoming && allows("pool-change:manage");
  const openReview = useOpenReview();
  const pending = usePendingSubmissions({
    module: "pool-change",
    organization: account.pool_type,
    poolId: String(id),
    enabled: manage,
  });
  const [form] = Form.useForm<TransferRule>();
  const [editing, setEditing] = useState<TransferRule | null>();
  const [saving, setSaving] = useState(false);
  const receipt = useSubmissionReceipt();
  const submit = async (deleteId?: number) => {
    if (saving) return;
    setSaving(true);
    try {
      const result = deleteId
        ? await removeTransfer(deleteId)
        : await submitTransfer({
            ...(await form.validateFields()),
            id: editing?.id,
            target_pool_id: id,
          });
      receipt(result.data.review_id);
      setEditing(undefined);
    } catch (e) {
      if (e instanceof Error) message.error(e.message);
    } finally {
      setSaving(false);
    }
  };
  function open(rule: TransferRule | null) {
    form.resetFields();
    if (rule) form.setFieldsValue(rule);
    else if (received[0]) form.setFieldsValue({ source_pool_id: received[0].source_pool_id });
    setEditing(rule);
  }
  if (isLoading) return <Spin />;
  if (error) return <Alert type="error" message={error.message} />;
  if (!incoming && !records.length) return null;
  const today = dayjs().format("YYYY-MM-DD");
  return (
    <Card
      size="small"
      className="mb-4"
      title={
        <Space>
          {t("转入比例变更")}
          <Tag color={incoming ? "cyan" : "purple"}>{account.pool_name}</Tag>
        </Space>
      }
      extra={
        manage && (
          <Button type="primary" onClick={() => open(null)}>
            {t("新增转入比例")}
          </Button>
        )
      }
    >
      {manage && pending.isError && (
        <Alert
          className="mb-2"
          type="warning"
          message={t("待审核申请加载失败")}
          action={
            <Button size="small" onClick={() => void pending.refetch()}>
              {t("重试")}
            </Button>
          }
        />
      )}
      {manage &&
        pending.data
          ?.filter((r) => r.operation.includes(".transfer-"))
          .map((r) => (
            <Alert
              className="mb-2"
              type="info"
              key={r.id}
              showIcon
              message={t("待审核") + " · " + operationName(r.operation)}
              action={
                <Button
                  type="link"
                  size="small"
                  onClick={() => openReview(r.id, account.pool_type, "history")}
                >
                  #{r.id}
                </Button>
              }
            />
          ))}
      <Table<TransferRule>
        rowKey="id"
        size="small"
        scroll={{ x: 850 }}
        dataSource={records}
        pagination={records.length > 10 ? { pageSize: 10 } : false}
        columns={[
          { title: t("来源子账户"), dataIndex: "source_name" },
          { title: t("转入子账户"), dataIndex: "target_name" },
          { title: t("转入比例"), dataIndex: "transfer_ratio", render: (n) => <strong>{n}%</strong> },
          { title: t("生效日期"), dataIndex: "start_time" },
          { title: t("结束日期"), dataIndex: "end_time", render: (v) => v || t("长期有效") },
          {
            title: t("状态"),
            render: (_, r) =>
              r.start_time > today ? (
                <Tag>{t("未生效")}</Tag>
              ) : r.end_time && r.end_time < today ? (
                <Tag>{t("已结束")}</Tag>
              ) : (
                <Tag color="green">{t("生效中")}</Tag>
              ),
          },
          { title: t("备注"), dataIndex: "remark" },
          {
            title: t("操作"),
            hidden: !manage,
            render: (_, r) =>
              manage &&
              Number(r.target_pool_id) === id && (
                <Space>
                  <Button type="link" onClick={() => open(r)}>
                    {t("编辑")}
                  </Button>
                  <Popconfirm
                    title={t("确认提交删除申请？这会影响对应日期的报表。")}
                    onConfirm={() => submit(r.id)}
                  >
                    <Button danger type="link">
                      {t("删除")}
                    </Button>
                  </Popconfirm>
                </Space>
              ),
          },
        ]}
      />
      <Modal
        open={editing !== undefined}
        title={t("转入比例变更")}
        okText={t("提交审核")}
        confirmLoading={saving}
        onOk={() => submit()}
        onCancel={() => setEditing(undefined)}
        forceRender
      >
        <Form form={form} layout="vertical" className="record-form">
          {!editing && received.some((r) => !r.end_time) && (
            <Alert
              className="mb-3"
              type="info"
              message={t("已有长期有效记录，请先调整原记录的结束日期，审核生效后再新增。")}
            />
          )}
          <TransferFields
            organization={account.pool_type}
            venueId={account.venue_id}
            targetId={dedicated ? undefined : id}
            locked={!!editing}
          />
          <Form.Item name="remark" label={t("备注")}>
            <Input.TextArea maxLength={500} rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}
