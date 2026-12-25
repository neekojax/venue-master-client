import React, { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, Button, DatePicker, Form, InputNumber, message, Modal, Popconfirm, Radio, Space } from "antd";
import dayjs, { Dayjs } from "dayjs";
import { Plus, RotateCw } from "lucide-react";
import HashrateTable from "./HashrateTable";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";

import { t } from "@/locales";
import {
  useAssetPoolRecordCreate,
  useAssetPoolRecordDelete,
  useAssetPoolRecordList,
  useAssetPoolRecordRebuild,
  useAssetPoolRecordUpdate,
} from "@/pages/mining/hook.ts";
import type { AssetPoolRecord, AssetPoolRecordCreate, AssetPoolRecordUpdate } from "@/pages/mining/type.tsx";
import { useSubmissionReceipt } from "@/pages/reviews/my-submissions";
import { usePendingSubmissions } from "@/pages/reviews/use-pending-submissions";

type AssetPoolRecordFormValues = {
  start_time: Dayjs;
  theoretical_hashrate: number;
  hosted_machine: number;
  is_overclocked?: number;
  overclock_hashrate_per_machine?: number;
  leased_power?: number;
  is_cloud_power?: number;
  asset_record_id?: number;
  end_time?: Dayjs;
  base_record_id?: number;
  source_type?: number;
};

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

const SOURCE_TYPE_OPTIONS = [
  { label: t("资产同步"), value: 1 },
  { label: t("手动调整"), value: 2 },
];

const AssetPoolRecordHistory: React.FC = () => {
  const { allows, organization } = useOrganizationPermissions();
  const canManage = allows("asset-pool-record:manage");
  const showReceipt = useSubmissionReceipt();
  const params = useParams<{ venueId: string; poolId: string }>();
  const venueId = Number(params.venueId);
  const poolId = String(params.poolId);

  const pending = usePendingSubmissions({
    module: "asset-pool-record",
    organization,
    poolId,
    enabled: canManage,
  });
  const { data, isLoading, isError, error, refetch } = useAssetPoolRecordList(poolId);
  const createMutation = useAssetPoolRecordCreate();
  const updateMutation = useAssetPoolRecordUpdate();
  const deleteMutation = useAssetPoolRecordDelete();
  const rebuildMutation = useAssetPoolRecordRebuild();

  const [page, setPage] = useState(1);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AssetPoolRecord | null>(null);
  const [form] = Form.useForm<AssetPoolRecordFormValues>();
  const isCloudPower = Form.useWatch("is_cloud_power", form);
  const isOverclocked = Form.useWatch("is_overclocked", form);
  const sourceType = Form.useWatch("source_type", form);

  const records: AssetPoolRecord[] = useMemo(() => {
    const list = Array.isArray(data?.data) ? (data.data as AssetPoolRecord[]) : [];
    return [...list].sort((a, b) => dayjs(a.start_time).valueOf() - dayjs(b.start_time).valueOf());
  }, [data]);

  const openCreate = () => {
    setEditingRecord(null);
    setIsModalOpen(true);
    form.resetFields();
    form.setFieldsValue({
      start_time: dayjs().startOf("day"),
      theoretical_hashrate: 0,
      hosted_machine: 0,
      is_cloud_power: 0,
      leased_power: 0,
      is_overclocked: 0,
      overclock_hashrate_per_machine: 0,
      source_type: 2,
    });
  };

  const openEdit = (record: AssetPoolRecord) => {
    setEditingRecord(record);
    setIsModalOpen(true);
    form.setFieldsValue({
      start_time: dayjs(record.start_time),
      theoretical_hashrate: Number(record.theoretical_hashrate ?? 0) / 1000,
      hosted_machine: record.hosted_machine,
      is_cloud_power: record.is_cloud_power ?? 0,
      leased_power: record.leased_power ?? 0,
      is_overclocked: record.is_overclocked ?? 0,
      overclock_hashrate_per_machine: record.overclock_hashrate_per_machine ?? 0,
      asset_record_id: record.asset_record_id,
      end_time: record.end_time ? dayjs(record.end_time) : undefined,
      base_record_id: record.base_record_id,
      source_type: 2,
    });
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingRecord(null);
    form.resetFields();
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const isManual = Number(values.source_type ?? 2) === 2;
      const payload: AssetPoolRecordCreate = {
        venue_id: venueId,
        pool_id: Number(poolId),
        start_time: dayjs(values.start_time).startOf("day").format("YYYY-MM-DD HH:mm:ss"),
        // 表单按 PH/s 输入；后端资产记录接口按 TH/s 存储。
        theoretical_hashrate: Number(values.theoretical_hashrate) * 1000,
        hosted_machine: Number(values.hosted_machine),
        is_cloud_power: Number(values.is_cloud_power ?? 0),
        leased_power: Number(values.leased_power ?? 0),
        is_overclocked: Number(values.is_overclocked ?? 0),
        overclock_hashrate_per_machine: Number(values.overclock_hashrate_per_machine ?? 0),
        asset_record_id: isManual
          ? 0
          : values.asset_record_id == null
            ? undefined
            : Number(values.asset_record_id),
        end_time: values.end_time ? dayjs(values.end_time).format("YYYY-MM-DD HH:mm:ss") : "",
        base_record_id: isManual
          ? 0
          : values.base_record_id == null
            ? undefined
            : Number(values.base_record_id),
        source_type: Number(values.source_type ?? 2),
      };

      if (editingRecord) {
        const result = await updateMutation.mutateAsync({
          ...payload,
          id: editingRecord.id,
        } as AssetPoolRecordUpdate);
        showReceipt(result.data.review_id);
      } else {
        const result = await createMutation.mutateAsync(payload);
        setPage(1);
        showReceipt(result.data.review_id);
      }

      closeModal();
    } catch (e) {
      if ((e as { errorFields?: unknown[] })?.errorFields) {
        return;
      }
      message.error((e as Error).message || t("保存失败"));
    }
  };

  const handleDelete = async (record: AssetPoolRecord) => {
    try {
      const result = await deleteMutation.mutateAsync(record.id);
      showReceipt(result.data.review_id);
    } catch (e) {
      message.error((e as Error).message || t("删除失败"));
    }
  };

  const handleRebuild = async () => {
    try {
      await rebuildMutation.mutateAsync({
        venue_id: venueId,
        pool_id: Number(poolId),
      });
      message.success(t("已触发资产接管历史重建"));
    } catch (e) {
      message.error((e as Error).message || t("重建失败"));
    }
  };

  return (
    <>
      <HashrateTable
        asset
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
              message={(error as Error)?.message || t("资产接管历史加载失败")}
              action={
                <Button size="small" onClick={() => void refetch()}>
                  {t("重试")}
                </Button>
              }
            />
          )
        }
        actions={
          <Space wrap>
            <Popconfirm
              title={t("确认按当前资产数据重建该主矿池历史？")}
              onConfirm={() => void handleRebuild()}
              okText={t("重建")}
              cancelText={t("取消")}
            >
              <Button size="middle" icon={<RotateCw size={15} />} loading={rebuildMutation.isPending}>
                {t("重建历史")}
              </Button>
            </Popconfirm>
            <Button type="primary" size="middle" icon={<Plus size={16} />} onClick={openCreate}>
              {t("新增历史")}
            </Button>
          </Space>
        }
      />

      <Modal
        title={editingRecord ? t("编辑资产接管历史") : t("新增资产接管历史")}
        open={isModalOpen}
        onOk={() => void handleSubmit()}
        okText={t("提交审核")}
        onCancel={closeModal}
        confirmLoading={
          createMutation.isPending ||
          updateMutation.isPending ||
          rebuildMutation.isPending ||
          deleteMutation.isPending
        }
        destroyOnClose
        width={820}
      >
        <Form form={form} layout="vertical" preserve={false}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Form.Item
              label={t("开始日期")}
              name="start_time"
              rules={[{ required: true, message: t("请选择开始日期") }]}
            >
              <DatePicker className="w-full" />
            </Form.Item>
            <Form.Item label={t("结束时间")} name="end_time">
              <DatePicker className="w-full" showTime />
            </Form.Item>
            <Form.Item
              label={t("理论算力(PH/s)")}
              name="theoretical_hashrate"
              rules={[{ required: true, message: t("请输入理论算力") }]}
            >
              <InputNumber className="w-full" min={0} precision={3} />
            </Form.Item>
            <Form.Item
              label={t("托管机器")}
              name="hosted_machine"
              rules={[{ required: true, message: t("请输入托管机器数") }]}
            >
              <InputNumber className="w-full" min={0} />
            </Form.Item>
            <Form.Item
              label={t("算力类型")}
              name="is_cloud_power"
              rules={[{ required: true, message: t("请选择算力类型") }]}
              className="md:col-span-2"
            >
              <Radio.Group
                className="w-full"
                onChange={(e) => {
                  if (![2, 3].includes(Number(e.target.value))) {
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
                disabled={![2, 3].includes(Number(isCloudPower ?? 0))}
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
              <InputNumber className="w-full" min={0} disabled={Number(isOverclocked ?? 0) !== 1} />
            </Form.Item>
            <Form.Item
              label={t("来源类型")}
              name="source_type"
              rules={[{ required: true, message: t("请选择来源类型") }]}
            >
              <Radio.Group disabled options={SOURCE_TYPE_OPTIONS} />
            </Form.Item>
            <Form.Item label={t("资产记录ID")} name="asset_record_id" hidden={Number(sourceType ?? 2) === 2}>
              <InputNumber className="w-full" min={0} />
            </Form.Item>
            <Form.Item label={t("基线记录ID")} name="base_record_id" hidden={Number(sourceType ?? 2) === 2}>
              <InputNumber className="w-full" min={0} />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </>
  );
};

export default AssetPoolRecordHistory;
