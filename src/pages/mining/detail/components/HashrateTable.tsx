import { type ReactNode, useMemo, useState } from "react";
import { Alert, Button, Table, Tag } from "antd";
import type { ColumnType } from "antd/es/table";
import { ChartNoAxesCombined, History } from "lucide-react";
import { displayHashrate, displayNumber, getOverlappingRecordIds } from "../record-display";
import { type TimelineRow, withPendingColumns, withPendingRows } from "./pending-timeline";
import { RecordActions, RecordPanel, RecordTime } from "./RecordPanel";

import { t } from "@/locales";
import type { AssetPoolRecord } from "@/pages/mining/type";
import type { Review } from "@/pages/reviews/review-presentation";

function powerBadge(value?: number) {
  const types = [t("正常"), t("云算力"), t("全部租赁"), t("含租赁算力"), t("待撤场")];
  return (
    <Tag bordered={false} className="record-power-type">
      {types[Number(value ?? 0)] ?? t("未知")}
    </Tag>
  );
}

function sourceBadge(value?: number) {
  const manual = Number(value) === 2;
  return (
    <Tag bordered={false} color={manual ? "orange" : "blue"}>
      {manual ? t("手动调整") : t("资产同步")}
    </Tag>
  );
}

function hashColumns(asset: boolean, overlaps: Set<number>): ColumnType<TimelineRow>[] {
  const columns: ColumnType<TimelineRow>[] = [
    {
      title: t("开始时间"),
      dataIndex: "start_time",
      key: "start_time",
      render: (value: string, row) => (
        <div className="record-start">
          <RecordTime value={value} />
          {overlaps.has(row.id) && <Tag color="error">{t("时间重叠")}</Tag>}
        </div>
      ),
    },
    {
      title: t("结束时间"),
      dataIndex: "end_time",
      key: "end_time",
      render: (value: string) => <RecordTime value={value} end />,
    },
    {
      title: (
        <>
          {t("理论算力")} <small>PH/s</small>
        </>
      ),
      dataIndex: "theoretical_hashrate",
      key: "theoretical_hashrate",
      align: "right",
      render: (value: number) => <strong className="record-hash">{displayHashrate(value, asset)}</strong>,
    },
    {
      title: (
        <>
          {t("托管机器")} <small>{t("台")}</small>
        </>
      ),
      dataIndex: "hosted_machine",
      key: "hosted_machine",
      align: "right",
      render: (value: number) => displayNumber(value),
    },
    {
      title: t("算力类型"),
      dataIndex: "is_cloud_power",
      key: "is_cloud_power",
      align: "center",
      render: powerBadge,
    },
    {
      title: (
        <>
          {t("租赁算力")} <small>PH/s</small>
        </>
      ),
      dataIndex: "leased_power",
      key: "leased_power",
      align: "right",
      render: (value?: number) => displayNumber(value ?? 0),
    },
    {
      title: t("是否变频"),
      dataIndex: "is_overclocked",
      key: "is_overclocked",
      align: "center",
      render: (value?: number) =>
        Number(value) === 1 ? (
          <Tag bordered={false} color="gold">
            {t("是")}
          </Tag>
        ) : (
          <span className="record-muted">{t("否")}</span>
        ),
    },
    {
      title: (
        <>
          {t("变频单机算力")} <small>TH/s</small>
        </>
      ),
      dataIndex: "overclock_hashrate_per_machine",
      key: "overclock_hashrate_per_machine",
      align: "right",
      render: (value?: number) => displayNumber(value ?? 0),
    },
  ];
  if (asset)
    columns.push(
      {
        title: t("来源类型"),
        dataIndex: "source_type",
        key: "source_type",
        align: "center",
        render: sourceBadge,
      },
      {
        title: t("资产记录ID"),
        dataIndex: "asset_record_id",
        key: "asset_record_id",
        align: "right",
        render: (value) => value ?? "—",
      },
      {
        title: t("来源更新时间"),
        dataIndex: "source_updated_at",
        key: "source_updated_at",
        render: (value: string) => <RecordTime value={value} />,
      },
      {
        title: t("基线记录ID"),
        dataIndex: "base_record_id",
        key: "base_record_id",
        align: "right",
        render: (value) => value ?? "—",
      },
    );
  return columns;
}

type HashrateTableProps = {
  asset?: boolean;
  records: AssetPoolRecord[];
  loading: boolean;
  organization: string;
  pending: { data?: Review[]; isError: boolean; refetch: () => unknown };
  canManage: boolean;
  actions: ReactNode;
  onEdit: (row: AssetPoolRecord) => void;
  onDelete: (row: AssetPoolRecord) => Promise<void>;
  error?: ReactNode;
  page: number;
  onPageChange: (page: number) => void;
};

export default function HashrateTable({
  asset = false,
  records,
  loading,
  organization,
  pending,
  canManage,
  actions,
  onEdit,
  onDelete,
  error,
  page,
  onPageChange,
}: HashrateTableProps) {
  const [pageSize, setPageSize] = useState(20);
  const overlaps = useMemo(() => getOverlappingRecordIds(records), [records]);
  const rows = withPendingRows(
    records,
    canManage ? (pending.data ?? []).filter((r) => asset || !r.operation.includes(".transfer-")) : [],
  );
  const columns = hashColumns(asset, overlaps);
  if (canManage)
    columns.push({
      title: t("操作"),
      key: "action",
      fixed: "right",
      align: "center",
      width: 118,
      render: (_, row) => (
        <RecordActions
          onEdit={() => onEdit(row)}
          onDelete={() => onDelete(row)}
          confirmTitle={asset ? t("确认删除该资产接管历史？") : t("确认删除该记录？")}
          confirmText={t("提交审核")}
        />
      ),
    });

  return (
    <RecordPanel
      icon={asset ? History : ChartNoAxesCombined}
      title={asset ? t("资产接管算力历史") : t("算力变更记录")}
      count={loading || error ? undefined : rows.length}
      actions={canManage && actions}
      description={asset ? t("资产同步和手动调整记录，按开始时间升序排列") : undefined}
    >
      {error}
      {canManage && pending.isError && (
        <Alert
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
      <Table<TimelineRow>
        rowKey="id"
        tableLayout="auto"
        size="small"
        loading={loading}
        columns={withPendingColumns(columns, organization)}
        dataSource={rows}
        pagination={{
          current: Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize))),
          pageSize,
          onChange: (next, size) => {
            onPageChange(next);
            setPageSize(size);
          },
          hideOnSinglePage: rows.length <= 20,
          showSizeChanger: true,
        }}
        scroll={{ x: (asset ? 1010 : 870) + (canManage ? 118 : 0) }}
      />
    </RecordPanel>
  );
}
