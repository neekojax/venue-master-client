import { useCallback, useEffect, useMemo, useState } from "react";
import { SearchOutlined } from "@ant-design/icons";
import type { TableProps } from "antd";
import { Alert, Button, DatePicker, Empty, Form, Pagination, Select, Table, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import type { Dayjs } from "dayjs";
import { SiteTableName } from "../SiteTableName";
import { useAssetHashrateChangeList } from "./hook";
import type {
  AssetHashrateChangeListData,
  AssetHashrateChangePoolOption,
  AssetHashrateChangeQueryParams,
  AssetHashrateChangeRecord,
  AssetHashrateChangeVenueOption,
} from "./types";
import useAuthRedirect from "@/hooks/useAuthRedirect";

import "@/components/edit-table/styles.css";
import "../management-list.css";

import { t } from "@/locales";

const { RangePicker } = DatePicker;
const DEFAULT_PAGE_SIZE = 20;

type HistoryFilters = {
  venue_id?: number;
  pool_id?: number;
  hashrate_changed_at?: [Dayjs, Dayjs];
  updated_at?: [Dayjs, Dayjs];
};

function renderName(value?: string) {
  if (!value) return "-";
  return (
    <Tooltip title={value} trigger={["hover", "focus"]}>
      <span tabIndex={0} className="block truncate">
        {value}
      </span>
    </Tooltip>
  );
}

function formatDateTime(value?: string) {
  if (!value) return "-";
  return value.replace("T", " ").replace("Z", "");
}

export default function AssetHashrateHistoryPage() {
  useAuthRedirect();

  const [searchForm] = Form.useForm<HistoryFilters>();
  const [query, setQuery] = useState<AssetHashrateChangeQueryParams>({
    pageNum: 1,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  const selectedVenueId = Form.useWatch("venue_id", searchForm);

  const listQuery = useAssetHashrateChangeList(query);

  const listData = useMemo<AssetHashrateChangeListData>(() => {
    const payload = listQuery.data?.data;
    return {
      list: Array.isArray(payload?.list) ? payload.list : [],
      total: Number(payload?.total ?? 0),
      page: Number(payload?.page ?? payload?.pageNum ?? query.pageNum ?? 1),
      pageNum: Number(payload?.pageNum ?? payload?.page ?? query.pageNum ?? 1),
      pageSize: Number(payload?.pageSize ?? query.pageSize ?? DEFAULT_PAGE_SIZE),
      hasMore: Boolean(payload?.hasMore),
      venues: Array.isArray(payload?.venues) ? payload.venues : [],
    };
  }, [listQuery.data, query.pageNum, query.pageSize]);

  const venueOptions = useMemo(
    () =>
      listData.venues.map((venue: AssetHashrateChangeVenueOption) => ({
        label: `${venue.venue_name || "-"} (${venue.venue_id})`,
        value: venue.venue_id,
      })),
    [listData.venues],
  );

  const poolOptions = useMemo(() => {
    const normalizePoolLabel = (pool: AssetHashrateChangePoolOption) => {
      const categorySuffix = pool.pool_category ? ` · ${pool.pool_category}` : "";
      return `${pool.pool_name || "-"} (${pool.pool_id})${categorySuffix}`;
    };

    if (selectedVenueId) {
      const currentVenue = listData.venues.find((venue) => venue.venue_id === selectedVenueId);
      return (currentVenue?.pools || []).map((pool) => ({
        label: normalizePoolLabel(pool),
        value: pool.pool_id,
      }));
    }

    return listData.venues.flatMap((venue) =>
      (venue.pools || []).map((pool) => ({
        label: `${venue.venue_name || "-"} / ${normalizePoolLabel(pool)}`,
        value: pool.pool_id,
      })),
    );
  }, [listData.venues, selectedVenueId]);

  useEffect(() => {
    const currentPoolId = searchForm.getFieldValue("pool_id");
    if (!currentPoolId) {
      return;
    }

    const poolExists = poolOptions.some((pool) => pool.value === currentPoolId);
    if (!poolExists) {
      searchForm.setFieldValue("pool_id", undefined);
    }
  }, [poolOptions, searchForm]);

  const handleSearch = useCallback(
    (values: HistoryFilters) => {
      setQuery({
        pageNum: 1,
        pageSize: query.pageSize ?? DEFAULT_PAGE_SIZE,
        venue_id: values.venue_id ? Number(values.venue_id) : undefined,
        pool_id: values.pool_id ? Number(values.pool_id) : undefined,
        hashrate_changed_at_start: values.hashrate_changed_at?.[0]?.format("YYYY-MM-DD HH:mm:ss"),
        hashrate_changed_at_end: values.hashrate_changed_at?.[1]?.format("YYYY-MM-DD HH:mm:ss"),
        updated_at_start: values.updated_at?.[0]?.format("YYYY-MM-DD HH:mm:ss"),
        updated_at_end: values.updated_at?.[1]?.format("YYYY-MM-DD HH:mm:ss"),
      });
    },
    [query.pageSize],
  );

  const handleReset = useCallback(() => {
    searchForm.resetFields();
    setQuery({
      pageNum: 1,
      pageSize: query.pageSize ?? DEFAULT_PAGE_SIZE,
    });
  }, [query.pageSize, searchForm]);

  const columns = useMemo<ColumnsType<AssetHashrateChangeRecord>>(
    () => [
      {
        title: t("序号"),
        key: "index",
        width: 60,
        align: "center",
        className: "mining-list-index",
        render: (_: unknown, __: AssetHashrateChangeRecord, index: number) =>
          (listData.pageNum - 1) * listData.pageSize + index + 1,
      },
      {
        title: t("场地"),
        dataIndex: "venue_name",
        key: "venue_name",
        ellipsis: { showTitle: false },
        render: (name?: string) => <SiteTableName name={name}>{renderName(name)}</SiteTableName>,
      },
      {
        title: t("子账户"),
        dataIndex: "pool_name",
        key: "pool_name",
        ellipsis: { showTitle: false },
        render: renderName,
      },
      {
        title: t("托管机器"),
        dataIndex: "hosted_machine",
        key: "hosted_machine",
        width: 100,
        align: "right",
        render: (value: number | undefined) => (
          <span className="tabular-nums">{value == null ? "-" : value.toLocaleString()}</span>
        ),
      },
      {
        title: (
          <>
            {t("理论算力")} <span className="font-normal text-slate-500">(PH/s)</span>
          </>
        ),
        dataIndex: "theoretical_hashrate",
        key: "theoretical_hashrate",
        width: 140,
        align: "right",
        render: (value: number | undefined) => {
          if (value == null) return "-";
          return <span className="font-medium tabular-nums text-blue-800">{(value / 1000).toFixed(2)}</span>;
        },
      },
      {
        title: t("算力变更时间"),
        dataIndex: "hashrate_changed_at",
        key: "hashrate_changed_at",
        width: 200,
        className: "tabular-nums",
        render: formatDateTime,
      },
      {
        title: t("更新时间"),
        dataIndex: "updated_at",
        key: "updated_at",
        width: 200,
        render: (value?: string) => (
          <span className="tabular-nums text-slate-500">{formatDateTime(value)}</span>
        ),
      },
    ],
    [listData.pageNum, listData.pageSize],
  );

  const tableLocale: TableProps<AssetHashrateChangeRecord>["locale"] = {
    emptyText: (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          query.venue_id || query.pool_id || query.hashrate_changed_at_start || query.updated_at_start
            ? t("暂无匹配数据")
            : t("暂无资产变更历史数据")
        }
      />
    ),
  };

  return (
    <div className="mining-management-list longdataTable">
      <Form
        form={searchForm}
        size="middle"
        layout="vertical"
        colon={false}
        onFinish={handleSearch}
        className="mining-list-toolbar mining-filter-form mining-history-form"
      >
        <Form.Item name="venue_id" label={t("场地")}>
          <Select
            aria-label={t("场地")}
            allowClear
            showSearch
            className="small-select"
            classNames={{ popup: { root: "small-select-dropdown" } }}
            placeholder={t("请选择场地")}
            optionFilterProp="label"
            options={venueOptions}
          />
        </Form.Item>
        <Form.Item name="pool_id" label={t("子账户")}>
          <Select
            aria-label={t("子账户")}
            allowClear
            showSearch
            className="small-select"
            classNames={{ popup: { root: "small-select-dropdown" } }}
            placeholder={selectedVenueId ? t("请选择该场地下的子账户") : t("请选择子账户")}
            optionFilterProp="label"
            options={poolOptions}
          />
        </Form.Item>
        <Form.Item name="hashrate_changed_at" label={t("算力变更时间")} className="mining-change-range">
          <RangePicker showTime />
        </Form.Item>
        <Form.Item name="updated_at" label={t("更新时间")}>
          <RangePicker showTime />
        </Form.Item>
        <div className="mining-query-actions">
          <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
            {t("查询记录")}
          </Button>
          <Button onClick={handleReset}>{t("重置")}</Button>
        </div>
      </Form>

      {listQuery.isError && (
        <Alert
          className="mx-2 mt-4"
          type="error"
          showIcon
          message={(listQuery.error as Error)?.message || t("资产变更历史列表加载失败")}
        />
      )}

      <Table<AssetHashrateChangeRecord>
        rowKey="id"
        className="mining-list-table custom-table edit-sets"
        columns={columns}
        dataSource={listData.list}
        loading={listQuery.isFetching}
        size="middle"
        tableLayout="fixed"
        scroll={{ x: 1110 }}
        locale={tableLocale}
        pagination={false}
      />
      <div className="mining-list-pagination">
        <Pagination
          current={listData.pageNum}
          pageSize={listData.pageSize}
          total={listData.total}
          showSizeChanger
          pageSizeOptions={[10, 20, 50]}
          showTotal={(total) => t("共 {{total}} 条记录", { total })}
          onChange={(pageNum, pageSize) => setQuery((prev) => ({ ...prev, pageNum, pageSize }))}
        />
      </div>
    </div>
  );
}
