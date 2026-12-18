import React, { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { SafetyCertificateOutlined } from "@ant-design/icons";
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
  Table,
  Tag,
} from "antd";
import type { ColumnType } from "antd/es/table";
import dayjs from "dayjs";
import { type TimelineRow, withPendingColumns, withPendingRows } from "./pending-timeline";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";

import { t } from "@/locales";
import AssetPoolRecordHistory from "@/pages/mining/detail/components/Asset-Pool-Record-History.tsx";
import {
  useAssetSiteInfoList,
  usePoolRecordCreate,
  usePoolRecordDelete,
  usePoolRecordList,
  usePoolRecordUpdate,
} from "@/pages/mining/hook.ts";
import type { AssetSiteInfo, PoolRecordCreate, PoolRecordUpdate } from "@/pages/mining/type.tsx";
import { useSubmissionReceipt } from "@/pages/reviews/my-submissions";
import { usePendingSubmissions } from "@/pages/reviews/use-pending-submissions";

type PoolRecord = {
  id: number;
  venue_id: number;
  pool_id: number;
  start_time: string;
  end_time: string;
  theoretical_hashrate: number;
  hosted_machine: number;
  is_cloud_power?: number;
  leased_power?: number;
  is_overclocked?: number;
  overclock_hashrate_per_machine?: number;
};

function getOverlappingRecordIds<T extends Pick<PoolRecord, "id" | "start_time" | "end_time">>(records: T[]) {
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

const OperationLog: React.FC = () => {
  const { allows, organization } = useOrganizationPermissions();
  const canManage = allows("pool-change:manage");
  const showReceipt = useSubmissionReceipt();
  const params = useParams<{ venueId: string; poolId: string }>();
  const venueId = params.venueId!;
  const poolId = params.poolId!;

  const pending = usePendingSubmissions({ module: "pool-change", organization, poolId, enabled: canManage });
  const { data, isLoading } = usePoolRecordList(poolId);
  const { data: assetSiteData } = useAssetSiteInfoList();
  const assetSite = (assetSiteData?.data?.list as AssetSiteInfo[] | undefined)?.find(
    (site) => Number(site.venue_id) === Number(venueId) && Number(site.pool_id) === Number(poolId),
  );
  const isAssetManaged = Number(assetSite?.asset_switch_enabled) === 1;
  const createMutation = usePoolRecordCreate();
  const updateMutation = usePoolRecordUpdate();
  const deleteMutation = usePoolRecordDelete();

  const [page, setPage] = useState(1);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PoolRecord | null>(null);
  const [form] = Form.useForm<PoolRecordCreate | PoolRecordUpdate>();
  const isCloudPower = Form.useWatch("is_cloud_power", form);
  const isOverclocked = Form.useWatch("is_overclocked", form);

  const records: PoolRecord[] = useMemo(() => {
    const list = (data?.data ?? []) as PoolRecord[];
    return [...list].sort((a, b) => dayjs(a.start_time).valueOf() - dayjs(b.start_time).valueOf());
  }, [data]);
  const overlappingRecordIds = useMemo(() => getOverlappingRecordIds(records), [records]);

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

  const openEdit = (record: PoolRecord) => {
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

  const handleDelete = async (record: PoolRecord) => {
    try {
      const result = await deleteMutation.mutateAsync(record.id);
      showReceipt(result.data.review_id);
    } catch (e) {
      if (!(e as { errorFields?: unknown[] }).errorFields) message.error((e as Error).message);
    }
  };

  const columns: ColumnType<TimelineRow>[] = [
    {
      title: t("开始时间"),
      dataIndex: "start_time",
      key: "start_time",
      render: (value: string, record) => (
        <span className="inline-flex items-center gap-2">
          {value}
          {overlappingRecordIds.has(record.id) ? <Tag color="error">{t("时间重叠")}</Tag> : null}
        </span>
      ),
    },
    { title: t("结束时间"), dataIndex: "end_time", key: "end_time" },
    { title: t("理论算力"), dataIndex: "theoretical_hashrate", key: "theoretical_hashrate" },
    { title: t("托管机器"), dataIndex: "hosted_machine", key: "hosted_machine", align: "right" },
    {
      title: t("算力区间类型"),
      dataIndex: "is_cloud_power",
      key: "is_cloud_power",
      render: (value: number | undefined) => renderCloudPowerTag(value),
    },
    {
      title: t("租赁算力(P)"),
      dataIndex: "leased_power",
      key: "leased_power",
      align: "right",
      render: (value: number | undefined) => value ?? 0,
    },
    {
      title: t("是否变频"),
      dataIndex: "is_overclocked",
      key: "is_overclocked",
      render: (value: number | undefined) => renderOverclockTag(value),
    },
    {
      title: t("变频后单机算力(T)"),
      dataIndex: "overclock_hashrate_per_machine",
      key: "overclock_hashrate_per_machine",
      align: "right",
      render: (value: number | undefined) => value ?? 0,
    },
    {
      title: t("操作"),
      key: "action",
      hidden: !canManage,
      width: 160,
      render: (_, record) => (
        <div className="flex gap-3">
          <a onClick={() => openEdit(record)}>{t("修改")}</a>
          <Popconfirm
            title={t("确认删除该记录？")}
            onConfirm={() => handleDelete(record)}
            okText={t("提交审核")}
            cancelText={t("取消")}
          >
            <a>{t("删除")}</a>
          </Popconfirm>
        </div>
      ),
    },
  ];

  return (
    <div>
      {isAssetManaged && (
        <Alert
          className="mb-4"
          type="info"
          showIcon
          icon={<SafetyCertificateOutlined />}
          message={<span className="font-semibold text-blue-700">{t("资产接管已开启")}</span>}
          description={
            assetSite?.asset_switch_at ? `${t("生效时间")}：${assetSite.asset_switch_at}` : undefined
          }
          style={{ border: "1px solid #91caff", background: "#e6f4ff", borderRadius: 8 }}
        />
      )}
      <div className="mb-4 flex items-center justify-between">
        {/* <div className="text-lg font-semibold">
                    操作记录（venueId: {venueId}, poolId: {poolId}）
                </div> */}
        <div></div>
        <Button type="primary" size="small" hidden={!canManage} onClick={openCreate}>
          {t("+ 新增记录")}
        </Button>
      </div>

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
        dataSource={withPendingRows(
          records,
          canManage ? (pending.data ?? []).filter((r) => !r.operation.includes(".transfer-")) : [],
        )}
        pagination={{ current: page, onChange: setPage, defaultPageSize: 20 }}
      />

      <AssetPoolRecordHistory />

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
    </div>
  );
};

export default OperationLog;
