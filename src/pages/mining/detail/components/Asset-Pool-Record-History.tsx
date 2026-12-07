import React, { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { HistoryOutlined, RedoOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  DatePicker,
  Form,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Radio,
  Space,
  Table,
  Tag,
} from "antd";
import type { ColumnType } from "antd/es/table";
import dayjs, { Dayjs } from "dayjs";
import { type TimelineRow, withPendingColumns, withPendingRows } from "./pending-timeline";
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

function getOverlappingRecordIds<T extends Pick<AssetPoolRecord, "id" | "start_time" | "end_time">>(
  records: T[],
) {
  const ranges = records.flatMap((record) => {
    const start = dayjs(record.start_time);
    if (!start.isValid()) return [];
    const parsedEnd = record.end_time ? dayjs(record.end_time) : null;
    const end = parsedEnd?.isValid() ? parsedEnd.valueOf() : Number.POSITIVE_INFINITY;
    const startValue = start.valueOf();
    return end <= startValue ? [] : [{ id: record.id, start: startValue, end }];
  });
  const overlappingIds = new Set<number>();

  for (let currentIndex = 0; currentIndex < ranges.length; currentIndex += 1) {
    for (let compareIndex = currentIndex + 1; compareIndex < ranges.length; compareIndex += 1) {
      const current = ranges[currentIndex];
      const compared = ranges[compareIndex];
      if (Math.max(current.start, compared.start) < Math.min(current.end, compared.end)) {
        overlappingIds.add(current.id);
        overlappingIds.add(compared.id);
      }
    }
  }

  return overlappingIds;
}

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

function renderCloudPowerTag(value: number | undefined) {
  const normalizedValue = Number(value ?? 0);
  const matchedOption = CLOUD_POWER_OPTIONS.find((item) => item.value === normalizedValue);

  const colorMap: Record<number, string> = {
    0: "default",
    1: "blue",
    2: "purple",
    3: "cyan",
    4: "volcano",
  };

  return <Tag color={colorMap[normalizedValue] ?? "default"}>{matchedOption?.label ?? t("正常")}</Tag>;
}

function renderOverclockTag(value: number | undefined) {
  const normalizedValue = Number(value ?? 0);
  return (
    <Tag color={normalizedValue === 1 ? "gold" : "default"}>{normalizedValue === 1 ? t("是") : t("否")}</Tag>
  );
}

function renderSourceTypeTag(value: number | undefined) {
  const normalizedValue = Number(value ?? 1);
  const matchedOption = SOURCE_TYPE_OPTIONS.find((item) => item.value === normalizedValue);
  return (
    <Tag color={normalizedValue === 2 ? "orange" : "geekblue"}>{matchedOption?.label ?? t("资产同步")}</Tag>
  );
}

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
  const { data, isLoading, isError, error } = useAssetPoolRecordList(poolId);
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
  const overlappingRecordIds = useMemo(() => getOverlappingRecordIds(records), [records]);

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

  const columns: ColumnType<TimelineRow>[] = [
    {
      title: t("开始时间"),
      dataIndex: "start_time",
      key: "start_time",
      width: 230,
      render: (value: string, record) => (
        <span className="inline-flex items-center gap-2">
          {value}
          {overlappingRecordIds.has(record.id) ? <Tag color="error">{t("时间重叠")}</Tag> : null}
        </span>
      ),
    },
    {
      title: t("结束时间"),
      dataIndex: "end_time",
      key: "end_time",
      width: 160,
      render: (value: string | undefined) => value || "-",
    },
    {
      title: t("理论算力(PH/s)"),
      dataIndex: "theoretical_hashrate",
      key: "theoretical_hashrate",
      width: 130,
      render: (value: number | null | undefined) =>
        value != null && Number.isFinite(Number(value)) ? (Number(value) / 1000).toFixed(3) : "-",
    },
    {
      title: t("托管机器"),
      dataIndex: "hosted_machine",
      key: "hosted_machine",
      width: 110,
      align: "right",
    },
    {
      title: t("算力类型"),
      dataIndex: "is_cloud_power",
      key: "is_cloud_power",
      width: 170,
      render: (value: number | undefined) => renderCloudPowerTag(value),
    },
    {
      title: t("租赁算力(P)"),
      dataIndex: "leased_power",
      key: "leased_power",
      width: 120,
      align: "right",
      render: (value: number | undefined) => value ?? 0,
    },
    {
      title: t("是否变频"),
      dataIndex: "is_overclocked",
      key: "is_overclocked",
      width: 100,
      render: (value: number | undefined) => renderOverclockTag(value),
    },
    {
      title: t("变频后单机算力(T)"),
      dataIndex: "overclock_hashrate_per_machine",
      key: "overclock_hashrate_per_machine",
      width: 150,
      align: "right",
      render: (value: number | undefined) => value ?? 0,
    },
    {
      title: t("来源类型"),
      dataIndex: "source_type",
      key: "source_type",
      width: 100,
      render: (value: number | undefined) => renderSourceTypeTag(value),
    },
    {
      title: t("资产记录ID"),
      dataIndex: "asset_record_id",
      key: "asset_record_id",
      width: 120,
      render: (value: number | undefined) => value ?? "-",
    },
    {
      title: t("来源更新时间"),
      dataIndex: "source_updated_at",
      key: "source_updated_at",
      width: 230,
      render: (value: string | undefined) => value || "-",
    },
    {
      title: t("基线记录ID"),
      dataIndex: "base_record_id",
      key: "base_record_id",
      width: 120,
      render: (value: number | undefined) => value ?? "-",
    },
    {
      title: t("操作"),
      key: "action",
      hidden: !canManage,
      fixed: "right",
      width: 160,
      render: (_: unknown, record) => (
        <Space size="middle">
          <a onClick={() => openEdit(record)}>{t("修改")}</a>
          <Popconfirm
            title={t("确认删除该资产接管历史？")}
            onConfirm={() => void handleDelete(record)}
            okText={t("提交审核")}
            cancelText={t("取消")}
          >
            <a>{t("删除")}</a>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="mt-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <HistoryOutlined className="text-sky-600" />
            <span>{t("资产接管算力历史")}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {t("展示资产系统同步和手动调整生成的算力变更历史，按开始日期升序显示。")}
          </div>
        </div>
        <Space wrap style={{ display: canManage ? undefined : "none" }}>
          <Popconfirm
            title={t("确认按当前资产数据重建该主矿池历史？")}
            onConfirm={() => void handleRebuild()}
            okText={t("重建")}
            cancelText={t("取消")}
          >
            <Button icon={<RedoOutlined />} loading={rebuildMutation.isPending}>
              {t("重建历史")}
            </Button>
          </Popconfirm>
          <Button type="primary" hidden={!canManage} onClick={openCreate}>
            {t("+ 新增历史")}
          </Button>
        </Space>
      </div>

      {isError ? (
        <Alert
          className="mb-4"
          type="error"
          showIcon
          message={(error as Error)?.message || t("资产接管历史加载失败")}
        />
      ) : null}

      {canManage && pending.isError && (
        <Alert
          className="mb-2"
          type="warning"
          showIcon
          message={t("待审核申请加载失败")}
          action={
            <Button size="small" onClick={() => void pending.refetch()}>
              {t("重试")}
            </Button>
          }
        />
      )}
      <Table
        rowKey="id"
        loading={isLoading}
        columns={withPendingColumns(columns, organization)}
        dataSource={withPendingRows(records, canManage ? (pending.data ?? []) : [])}
        pagination={{ current: page, onChange: setPage, defaultPageSize: 20, showSizeChanger: true }}
        scroll={{ x: 1800 }}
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
    </div>
  );
};

export default AssetPoolRecordHistory;
