import React, { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, Button, DatePicker, Form, InputNumber, message, Modal, Radio } from "antd";
import dayjs from "dayjs";
import { Plus } from "lucide-react";
import HashrateTable from "./HashrateTable";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";

import { t } from "@/locales";
import {
  usePoolRecordCreate,
  usePoolRecordDelete,
  usePoolRecordList,
  usePoolRecordUpdate,
} from "@/pages/mining/hook.ts";
import type { PoolRecordCreate, PoolRecordUpdate } from "@/pages/mining/type.tsx";
import { useSubmissionReceipt } from "@/pages/reviews/my-submissions";
import { usePendingSubmissions } from "@/pages/reviews/use-pending-submissions";

const CLOUD_POWER_OPTIONS = [
  { label: t("正常"), value: 0 },
  { label: t("云算力"), value: 1 },
  { label: t("租赁算力（整条为租赁）"), value: 2 },
  { label: t("含租赁算力"), value: 3 },
  { label: t("待撤场"), value: 4 },
];

const OVERCLOCK_OPTIONS = [
  { label: t("否"), value: 0 },
  { label: t("是"), value: 1 },
];

const OperationLog: React.FC = () => {
  const { allows, organization } = useOrganizationPermissions();
  const canManage = allows("pool-change:manage");
  const showReceipt = useSubmissionReceipt();
  const params = useParams<{ venueId: string; poolId: string }>();
  const venueId = params.venueId!;
  const poolId = params.poolId!;

  const pending = usePendingSubmissions({ module: "pool-change", organization, poolId, enabled: canManage });
  const { data, isLoading, isError, refetch } = usePoolRecordList(poolId);
  const createMutation = usePoolRecordCreate();
  const updateMutation = usePoolRecordUpdate();
  const deleteMutation = usePoolRecordDelete();

  const [page, setPage] = useState(1);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PoolRecordUpdate | null>(null);
  const [form] = Form.useForm<PoolRecordCreate | PoolRecordUpdate>();
  const isCloudPower = Form.useWatch("is_cloud_power", form);
  const isOverclocked = Form.useWatch("is_overclocked", form);

  const records: PoolRecordUpdate[] = useMemo(() => {
    const list = Array.isArray(data?.data) ? (data.data as PoolRecordUpdate[]) : [];
    return [...list].sort((a, b) => dayjs(a.start_time).valueOf() - dayjs(b.start_time).valueOf());
  }, [data]);

  const openCreate = () => {
    setEditingRecord(null);
    setIsModalOpen(true);
    form.resetFields();
    form.setFieldsValue({
      venue_id: Number(venueId),
      pool_id: Number(poolId),
      is_cloud_power: 0,
      leased_power: 0,
      is_overclocked: 0,
      overclock_hashrate_per_machine: 0,
    } as any);
  };

  const openEdit = (record: PoolRecordUpdate) => {
    setEditingRecord(record);
    setIsModalOpen(true);
    form.setFieldsValue({
      id: record.id as any,
      venue_id: record.venue_id,
      pool_id: record.pool_id,
      start_time: dayjs(record.start_time),
      end_time: dayjs(record.end_time),
      theoretical_hashrate: record.theoretical_hashrate,
      hosted_machine: record.hosted_machine,
      is_cloud_power: record.is_cloud_power ?? 0,
      leased_power: record.leased_power ?? 0,
      is_overclocked: record.is_overclocked ?? 0,
      overclock_hashrate_per_machine: record.overclock_hashrate_per_machine ?? 0,
    } as any);
  };

  const handleSubmit = async () => {
    const values = await form.validateFields();
    const payload = {
      // ...values,
      venue_id: Number(venueId),
      pool_id: Number(poolId),
      hosted_machine: Number(values.hosted_machine),
      theoretical_hashrate: Number(values.theoretical_hashrate),
      is_cloud_power: Number(values.is_cloud_power ?? 0),
      leased_power: Number(values.leased_power ?? 0),
      is_overclocked: Number(values.is_overclocked ?? 0),
      overclock_hashrate_per_machine: Number(values.overclock_hashrate_per_machine ?? 0),
      start_time:
        typeof values.start_time === "string"
          ? values.start_time
          : dayjs(values.start_time).format("YYYY-MM-DD HH:mm:ss"),
      end_time:
        typeof values.end_time === "string"
          ? values.end_time
          : dayjs(values.end_time).format("YYYY-MM-DD HH:mm:ss"),
    } as PoolRecordCreate & PoolRecordUpdate;

    try {
      if (editingRecord) {
        const result = await updateMutation.mutateAsync({
          ...(payload as PoolRecordUpdate),
          id: editingRecord.id,
        });
        showReceipt(result.data.review_id);
      } else {
        const result = await createMutation.mutateAsync(payload as PoolRecordCreate);
        setPage(1);
        showReceipt(result.data.review_id);
      }
      setIsModalOpen(false);
      form.resetFields();
    } catch (e) {
      if (!(e as { errorFields?: unknown[] }).errorFields) message.error((e as Error).message);
    }
  };

  const handleDelete = async (record: PoolRecordUpdate) => {
    try {
      const result = await deleteMutation.mutateAsync(record.id);
      showReceipt(result.data.review_id);
    } catch (e) {
      if (!(e as { errorFields?: unknown[] }).errorFields) message.error((e as Error).message);
    }
  };

  return (
    <>
      <HashrateTable
        records={records}
        loading={isLoading}
        organization={organization}
        canManage={canManage}
        pending={pending}
        page={page}
        onPageChange={setPage}
        onEdit={openEdit}
        onDelete={handleDelete}
        error={
          isError && (
            <Alert
              type="error"
              showIcon
              message={t("加载数据失败，请稍后重试")}
              action={
                <Button size="small" onClick={() => void refetch()}>
                  {t("重试")}
                </Button>
              }
            />
          )
        }
        actions={
          <Button type="primary" size="middle" icon={<Plus size={16} />} onClick={openCreate}>
            {t("新增记录")}
          </Button>
        }
      />

      <Modal
        title={editingRecord ? t("编辑记录") : t("新增记录")}
        open={isModalOpen}
        onOk={handleSubmit}
        okText={t("提交审核")}
        onCancel={() => setIsModalOpen(false)}
        confirmLoading={createMutation.isPending || updateMutation.isPending}
        destroyOnClose
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item
            label={t("开始时间")}
            name="start_time"
            rules={[{ required: true, message: t("请选择开始时间") }]}
          >
            <DatePicker showTime style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item
            label={t("结束时间")}
            name="end_time"
            rules={[{ required: true, message: t("请选择结束时间") }]}
          >
            <DatePicker showTime style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item
            label={t("理论算力")}
            name="theoretical_hashrate"
            rules={[{ required: true, message: t("请输入理论算力") }]}
          >
            <InputNumber className="w-full" min={0} placeholder={t("请输入理论算力")} />
          </Form.Item>
          <Form.Item
            label={t("托管机器")}
            name="hosted_machine"
            rules={[{ required: true, message: t("请输入托管机器") }]}
          >
            <InputNumber className="w-full" min={0} placeholder={t("请输入托管机器")} />
          </Form.Item>
          <Form.Item
            label={t("算力区间类型")}
            name="is_cloud_power"
            rules={[{ required: true, message: t("请选择算力区间类型") }]}
          >
            <Radio.Group
              className="w-full"
              onChange={(e) => {
                if (e.target.value !== 3) {
                  form.setFieldValue("leased_power", 0);
                }
              }}
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-x-8 gap-y-2">
                  {CLOUD_POWER_OPTIONS.slice(0, 3).map((option) => (
                    <Radio key={option.value} value={option.value}>
                      {option.label}
                    </Radio>
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-8 gap-y-2">
                  {CLOUD_POWER_OPTIONS.slice(3).map((option) => (
                    <Radio key={option.value} value={option.value}>
                      {option.label}
                    </Radio>
                  ))}
                </div>
              </div>
            </Radio.Group>
          </Form.Item>
          <Form.Item label={t("租赁算力(P)")} name="leased_power">
            <InputNumber
              className="w-full"
              min={0}
              disabled={Number(isCloudPower ?? 0) !== 3}
              placeholder={t("请输入租赁算力")}
            />
          </Form.Item>
          <Form.Item
            label={t("是否变频")}
            name="is_overclocked"
            rules={[{ required: true, message: t("请选择是否变频") }]}
          >
            <Radio.Group
              options={OVERCLOCK_OPTIONS}
              onChange={(e) => {
                if (e.target.value !== 1) {
                  form.setFieldValue("overclock_hashrate_per_machine", 0);
                }
              }}
            />
          </Form.Item>
          <Form.Item label={t("变频后单机算力(T)")} name="overclock_hashrate_per_machine">
            <InputNumber
              className="w-full"
              min={0}
              disabled={Number(isOverclocked ?? 0) !== 1}
              placeholder={t("请输入变频后单机算力")}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default OperationLog;
