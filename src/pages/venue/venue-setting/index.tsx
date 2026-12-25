import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ApartmentOutlined,
  CopyOutlined,
  EditOutlined,
  EnvironmentOutlined,
  ImportOutlined,
  PlusOutlined,
  SearchOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import type { TableColumnsType } from "antd";
import { Button, Form, Grid, Input, InputNumber, message, Modal, Select, Table, Tag, Tooltip } from "antd";
import { recordFormModal } from "@/components/edit-modal/appearance";
import { FormSection } from "@/components/edit-modal/form-section";
import ExcelUpload from "@/components/excel-upload";
import { useGoogleSheets } from "./GoogleSheets";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import useAuthRedirect from "@/hooks/useAuthRedirect.ts";
import { useSelector, useSettingsStore } from "@/stores";

import "./toolbar.css";
import "@/pages/mining/management-list.css";

import { t } from "@/locales";
import ResizableHeaderCell from "@/pages/custody-statistics/statistics/components/ResizableHeaderCell";
import { useMiningPoolList } from "@/pages/mining/hook.ts";
import { SiteTableName } from "@/pages/mining/SiteTableName";
import { useSubmissionReceipt } from "@/pages/reviews/my-submissions";
import { uploadVenueExcel } from "@/pages/venue/api.tsx";
import { useVenueList, useVenueNew, useVenueUpdate } from "@/pages/venue/hook/hook.ts";
import { VenueInfoParam } from "@/pages/venue/type.tsx";

const { TextArea } = Input;
const { Option } = Select;

interface Pool {
  pool_id: number;
  pool_type: string;
  pool_name: string;
  status: number; // 活跃
  account_lease_status?: "全部租赁" | "部分租赁" | "部分租赁算力" | "非租赁" | "待撤场";
  leased_power?: number | null;
}
interface Venue {
  id: number;
  venue_type: string;
  venue_name: string;
  venue_code: string | null;
  address: string | null;
  latitude?: number | null;
  longitude?: number | null;
  operation_mode: number;
  miner_type: string | null;
  pools: Pool[];
}

type PoolStatusFilter = number | "待撤场" | "部分租赁" | "全部租赁";

const operatingStatuses: Record<number, string> = { 0: "关机", 1: "活跃", 2: "已撤场", 3: "入库" };
const statusColors: Record<string, string> = {
  活跃: "#047857",
  关机: "#b42318",
  已撤场: "#64748b",
  入库: "#2563a5",
  待撤场: "#b54708",
  部分租赁: "#925b0b",
  全部租赁: "#6d46ab",
};
const statusFilters: PoolStatusFilter[] = [1, 0, 2, "待撤场", "部分租赁", "全部租赁"];

function PoolStatusLabel({ status }: { status: string }) {
  return (
    <span className="venue-list__status-label" style={{ color: statusColors[status] }}>
      {t(status)}
    </span>
  );
}

const VenueManagement: React.FC = () => {
  useAuthRedirect();
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const { lg: pinColumns } = Grid.useBreakpoint();
  const [venueNameColumnWidth, setVenueNameColumnWidth] = useState<number>(() => {
    const storedWidth = localStorage.getItem("venue-setting-venue-name-column-width");
    return Number(storedWidth) || 248;
  });

  const venuesQuery = useVenueList(poolType);
  const { data } = venuesQuery;
  const mainPoolsQuery = useMiningPoolList(poolType, "主矿池");
  const backupPoolsQuery = useMiningPoolList(poolType, "备用矿池");
  const [excelUploadModalVisible, setExcelUploadModalVisible] = useState(false);
  const mainPoolData = mainPoolsQuery.data;
  const backupPoolData = backupPoolsQuery.data;
  const [venues, setVenues] = useState<Venue[]>([]);
  const [searchText, setSearchText] = useState("");
  const [operationModes, setOperationModes] = useState<number[]>([]);
  const [poolStatuses, setPoolStatuses] = useState<PoolStatusFilter[]>([]);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [currentVenue, setCurrentVenue] = useState<Venue | null>(null);
  const [form] = Form.useForm();

  const showReceipt = useSubmissionReceipt();
  const newMutation = useVenueNew();
  const updateMutation = useVenueUpdate();

  const [pageSize, setPageSize] = useState(20);
  const [currentPage, setCurrentPage] = useState(1);
  const { allows } = useOrganizationPermissions();
  const canCreate = allows("venue:create");
  const canEdit = allows("venue:update");
  const sheets = useGoogleSheets(poolType, allows);
  const sheetColumnWidth = canEdit ? 218 : 120;
  const canImport = allows("power-consumption:import");

  // 按矿池 ID 把账户的租赁状态补到场地列表。
  useEffect(() => {
    if (data) {
      const leaseInfoByPoolId = new Map<number, Pick<Pool, "account_lease_status" | "leased_power">>(
        [...(mainPoolData?.data || []), ...(backupPoolData?.data || [])].map((pool: any) => [
          Number(pool.id),
          {
            account_lease_status: pool.account_lease_status,
            leased_power: pool.leased_power,
          },
        ]),
      );
      // console.log(data);
      if (Array.isArray(data.data)) {
        const formattedData = data.data.map((item: any) => ({
          id: item.id,
          venue_type: item.venue_type,
          venue_name: item.venue_name,
          venue_code: item.venue_code,
          address: item.address,
          latitude: item.latitude,
          longitude: item.longitude,
          operation_mode: item.operation_mode ?? 1,
          miner_type: item.miner_type,
          pools: (item.pools || []).map((pool: Pool) => ({
            ...pool,
            ...leaseInfoByPoolId.get(Number(pool.pool_id)),
          })),
        }));
        setVenues(formattedData);
      } else {
        message.error(t("获取场地数据失败: {{message}}", { message: data.data.message }));
      }
    }
  }, [backupPoolData, data, mainPoolData]);

  const filteredVenues = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return venues.filter((venue) => {
      const matchesSearch = [venue.venue_name, venue.venue_code, venue.address].some((field) =>
        String(field ?? "")
          .toLowerCase()
          .includes(query),
      );
      if (query && !matchesSearch) return false;
      if (operationModes.length && !operationModes.includes(Number(venue.operation_mode))) return false;
      if (!poolStatuses.length) return true;

      return venue.pools.some((pool) => {
        const lease = pool.account_lease_status === "部分租赁算力" ? "部分租赁" : pool.account_lease_status;
        const hasLeaseStatus = lease === "待撤场" || lease === "部分租赁" || lease === "全部租赁";
        return poolStatuses.some((status) =>
          typeof status === "string"
            ? status === lease
            : Number(pool.status) === status && (status !== 1 || !hasLeaseStatus),
        );
      });
    });
  }, [venues, searchText, operationModes, poolStatuses]);

  useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(filteredVenues.length / pageSize));
    setCurrentPage((page) => Math.min(page, lastPage));
  }, [filteredVenues.length, pageSize]);

  const handleAdd = () => {
    setCurrentVenue(null);
    form.resetFields();
    setIsModalVisible(true);
  };

  const handleEdit = (record: Venue) => {
    setCurrentVenue(record);
    form.setFieldsValue(record);
    setIsModalVisible(true);
  };

  const submitVenue = (values: VenueInfoParam) => {
    // API convention: latitude is longitude; longitude is latitude.
    values.latitude = values.latitude ?? null;
    values.longitude = values.longitude ?? null;
    if (currentVenue) {
      // 编辑
      updateMutation.mutate(
        { ...values, id: currentVenue.id },
        {
          onSuccess: (result) => {
            showReceipt(result.data.review_id);
            setIsModalVisible(false);
          },
          onError: (error) => {
            message.error(t("更新失败: {{message}}", { message: error.message }));
          },
        },
      );
    } else {
      // 新增
      const venueUpdate: VenueInfoParam = {
        id: 0,
        venue_name: values.venue_name,
        venue_code: values.venue_code,
        address: values.address,
        latitude: values.latitude,
        longitude: values.longitude,
        operation_mode: Number(values.operation_mode ?? 1),
        miner_type: values.miner_type,
      };

      newMutation.mutate(
        { poolType, data: venueUpdate },
        {
          onSuccess: (result) => {
            showReceipt(result.data.review_id);
            setIsModalVisible(false);
          },
          onError: (error) => {
            message.error(t("创建失败: {{message}}", { message: error.message }));
          },
        },
      );
    }
  };

  const handleModalCancel = () => {
    setIsModalVisible(false);
  };

  const handleCopyVenueName = async (venueName: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(venueName);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = venueName;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      message.success(t("已复制"));
    } catch {
      message.error(t("复制失败"));
    }
  };

  // 表格列定义
  const columns: TableColumnsType<Venue> = [
    {
      title: t("序号"),
      dataIndex: "id",
      width: 60,
      align: "center",
      className: "mining-list-index",
      fixed: pinColumns ? "left" : undefined,
      onHeaderCell: () => ({ style: { whiteSpace: "nowrap" as const } }),
      onCell: () => ({ style: { whiteSpace: "nowrap" as const } }),
      render(_text: string, _record: any, index: number) {
        return index + 1;
      },
    },
    {
      title: t("场地名称"),
      dataIndex: "venue_name",
      width: venueNameColumnWidth,
      fixed: pinColumns ? "left" : undefined,
      onHeaderCell: () =>
        ({
          width: venueNameColumnWidth,
          onColumnResize: (nextWidth: number) => {
            setVenueNameColumnWidth(nextWidth);
            localStorage.setItem("venue-setting-venue-name-column-width", String(nextWidth));
          },
        }) as any,
      render: (text: string, record: Venue) => (
        <SiteTableName name={text}>
          <Tooltip title={text} trigger={["hover", "focus"]}>
            <Link
              to={`/venue/detail/${record.id}`}
              className="min-w-0 truncate text-blue-600 hover:underline"
            >
              {text}
            </Link>
          </Tooltip>
          <Button
            className="venue-list__copy"
            type="text"
            size="small"
            title={t("复制")}
            aria-label={`${t("复制")} ${text}`}
            icon={<CopyOutlined />}
            onClick={() => void handleCopyVenueName(text)}
          />
        </SiteTableName>
      ),
      sorter: (a: Venue, b: Venue) => a.venue_name.localeCompare(b.venue_name),
    },
    {
      title: t("场地属性"),
      dataIndex: "operation_mode",
      width: 104,
      render: (value: number) =>
        Number(value) === 2 ? <Tag color="blue">{t("托管")}</Tag> : <Tag>{t("代管")}</Tag>,
    },
    {
      title: t("子账户"),
      dataIndex: "pools",
      width: 260,
      render: (pools: Pool[]) => {
        if (!pools?.length) return <span className="text-slate-400">—</span>;
        return (
          <div className="grid gap-1">
            {pools.map((pool, idx) => {
              const operationalStatus = operatingStatuses[Number(pool.status ?? -1)];
              const leaseStatus =
                pool.account_lease_status === "部分租赁算力" ? "部分租赁" : pool.account_lease_status;
              const shouldHideOperationalStatus =
                leaseStatus === "待撤场" || leaseStatus === "部分租赁" || leaseStatus === "全部租赁";
              const shouldShowLeaseStatus = leaseStatus && leaseStatus !== "非租赁";
              const leasePower = Number(pool.leased_power);
              const leasePowerText =
                leaseStatus === "部分租赁" && pool.leased_power != null && Number.isFinite(leasePower)
                  ? t("租赁算力 {{value}}", { value: `${leasePower.toFixed(2)} P` })
                  : "";
              return (
                <span key={`${pool.pool_id}-${idx}`} className="flex items-center gap-2 leading-snug">
                  <span className="min-w-0 flex-1 truncate text-slate-800" title={pool.pool_name}>
                    {pool.pool_name}
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    {!shouldHideOperationalStatus &&
                      (operationalStatus ? (
                        <PoolStatusLabel status={operationalStatus} />
                      ) : (
                        <span className="text-slate-400">—</span>
                      ))}
                    {shouldShowLeaseStatus ? (
                      <>
                        <PoolStatusLabel status={leaseStatus} />
                        {leasePowerText ? (
                          <span className="text-xs text-gray-500 tabular-nums">{leasePowerText}</span>
                        ) : null}
                      </>
                    ) : null}
                  </span>
                </span>
              );
            })}
          </div>
        );
      },
    },
    {
      title: t("场地代码"),
      dataIndex: "venue_code",
      width: 180,
      ellipsis: true,
      render: (code: string | null) => (
        <span className="text-slate-600" title={code ?? undefined}>
          {code || "—"}
        </span>
      ),
      sorter: (a: Venue, b: Venue) => (a.venue_code || "").localeCompare(b.venue_code || ""),
    },
    {
      title: t("经纬度"),
      key: "coordinates",
      width: 200,
      render: (_: unknown, record: Venue) => {
        // 接口约定：latitude 存经度，longitude 存纬度。
        const latitude = record.longitude;
        const longitude = record.latitude;
        const formatCoordinate = (value: number, positiveDirection: string, negativeDirection: string) =>
          `${Math.abs(Number(value)).toFixed(4)}°${Number(value) >= 0 ? positiveDirection : negativeDirection}`;

        if (latitude == null && longitude == null) return <span>—</span>;

        return (
          <span className="whitespace-nowrap text-slate-600 tabular-nums">
            {longitude != null ? formatCoordinate(longitude, "E", "W") : null}
            {latitude != null && longitude != null ? ", " : ""}
            {latitude != null ? formatCoordinate(latitude, "N", "S") : null}
          </span>
        );
      },
    },
  ];
  if (sheets.enabled) {
    columns.push({
      title:
        !canEdit && sheets.query.isError ? (
          <Tooltip title={t("加载失败，重试")}>
            <Button
              size="small"
              type="link"
              className="!px-0"
              icon={<SyncOutlined spin={sheets.query.isFetching} />}
              onClick={() => sheets.query.refetch()}
              aria-label={t("Google 表格") + " " + t("加载失败，重试")}
            >
              {t("Google 表格")}
            </Button>
          </Tooltip>
        ) : (
          t("Google 表格")
        ),
      key: "googleSheet",
      width: sheetColumnWidth,
      align: canEdit ? "left" : "center",
      render: (_, record) => sheets.cell(record.id, record.venue_name),
    });
  }
  if (canEdit) {
    columns.push({
      title: t("操作"),
      key: "action",
      width: 72,
      align: "center",
      fixed: pinColumns ? "right" : undefined,
      render: (_, record) => (
        <Button
          type="link"
          size="small"
          title={t("编辑")}
          icon={<EditOutlined />}
          aria-label={t("编辑")}
          onClick={() => handleEdit(record)}
        />
      ),
    });
  }

  const showExcelUploadModal = () => {
    setExcelUploadModalVisible(true);
  };

  const hideExcelUploadModal = () => {
    setExcelUploadModalVisible(false);
  };
  // Excel上传处理函数
  const handleExcelUpload = async (file: File) => {
    // try {
    const result = await uploadVenueExcel(file);

    // 如果有成功导入的数据，刷新页面
    if (result.success && result.data?.success_count > 0) {
      setTimeout(() => {
        window.location.reload();
      }, 2000); // 延迟2秒刷新，让用户看到结果
    }

    return result;
    // } catch (error: any) {
    //   // 不在这里显示错误消息，让Excel组件处理
    //   throw error;
    // }
  };

  return (
    <div className="venue-list mining-management-list">
      <div className="mining-list-toolbar venue-list__toolbar">
        <div className="venue-list__filters" role="search">
          <div className="venue-list__field venue-list__search">
            <label htmlFor="venue-list-search">{t("搜索")}</label>
            <Input
              id="venue-list-search"
              size="middle"
              aria-label={t("搜索场地名称、代码或地址")}
              placeholder={t("搜索场地名称、代码或地址")}
              prefix={<SearchOutlined className="text-gray-400" />}
              allowClear
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>
          <div className="venue-list__field">
            <label htmlFor="venue-list-attribute">{t("场地属性")}</label>
            <Select<number[]>
              id="venue-list-attribute"
              size="middle"
              mode="multiple"
              maxTagCount="responsive"
              aria-label={t("场地属性")}
              placeholder={t("全部")}
              allowClear
              value={operationModes}
              onChange={(values) => {
                setOperationModes(values);
                setCurrentPage(1);
              }}
            >
              <Option value={1}>{t("代管")}</Option>
              <Option value={2}>{t("托管")}</Option>
            </Select>
          </div>
          <div className="venue-list__field">
            <label htmlFor="venue-list-status">{t("子账户状态")}</label>
            <Select<PoolStatusFilter[]>
              id="venue-list-status"
              size="middle"
              mode="multiple"
              maxTagCount="responsive"
              placeholder={t("全部")}
              allowClear
              value={poolStatuses}
              onChange={(values) => {
                setPoolStatuses(values);
                setCurrentPage(1);
              }}
            >
              {statusFilters.map((value) => (
                <Option key={value} value={value}>
                  <PoolStatusLabel status={typeof value === "number" ? operatingStatuses[value] : value} />
                </Option>
              ))}
            </Select>
          </div>
          <Button
            size="middle"
            icon={<SyncOutlined />}
            loading={
              venuesQuery.isFetching ||
              mainPoolsQuery.isFetching ||
              backupPoolsQuery.isFetching ||
              sheets.query.isFetching
            }
            onClick={() =>
              Promise.all([
                venuesQuery.refetch(),
                mainPoolsQuery.refetch(),
                backupPoolsQuery.refetch(),
                ...(sheets.enabled ? [sheets.query.refetch()] : []),
              ])
            }
          >
            {t("刷新")}
          </Button>
        </div>
        {(canCreate || canImport || canEdit) && (
          <div className="venue-list__actions">
            {sheets.toolbar}
            {canCreate && (
              <Button size="middle" type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
                {t("新增场地")}
              </Button>
            )}
            {canImport && (
              <Button size="middle" icon={<ImportOutlined />} onClick={showExcelUploadModal}>
                {t("导入功耗")}
              </Button>
            )}
          </div>
        )}
      </div>

      <Table
        className="mining-list-table venue-list__table"
        size="small"
        tableLayout="fixed"
        components={{ header: { cell: ResizableHeaderCell } }}
        columns={columns}
        dataSource={filteredVenues}
        rowKey="id"
        scroll={{
          x: venueNameColumnWidth + 804 + (sheets.enabled ? sheetColumnWidth : 0) + (canEdit ? 72 : 0),
        }}
        pagination={{
          current: currentPage,
          pageSize,
          showSizeChanger: true,
          onChange: (page, size) => {
            setCurrentPage(size === pageSize ? page : 1);
            setPageSize(size);
          },
          showQuickJumper: true,
          showTotal: (total) => t("共 {{total}} 条", { total: total }),
        }}
      />

      {sheets.modal}
      <Modal
        {...recordFormModal}
        title={currentVenue ? t("编辑场地") : t("新增场地")}
        open={isModalVisible && (currentVenue ? canEdit : canCreate)}
        onOk={() => form.submit()}
        onCancel={handleModalCancel}
        okText={t("提交审核")}
        cancelText={t("取消")}
        confirmLoading={newMutation.isPending || updateMutation.isPending}
      >
        <Form
          name="venue_record"
          form={form}
          layout="vertical"
          size="middle"
          className="record-form"
          initialValues={{ operation_mode: 1 }}
          onFinish={submitVenue}
          scrollToFirstError
        >
          <FormSection title={t("基础信息")} icon={<ApartmentOutlined />}>
            <div className="record-form-grid">
              <Form.Item
                name="venue_name"
                label={t("场地名称")}
                rules={[{ required: true, message: t("请输入场地名称") }]}
              >
                <Input placeholder={t("请输入场地名称")} />
              </Form.Item>
              <Form.Item name="venue_code" label={t("场地代码")}>
                <Input placeholder={t("请输入场地代码")} />
              </Form.Item>
              <Form.Item name="miner_type" label={t("托管机型")}>
                <Input placeholder={t("托管机型")} />
              </Form.Item>
              <Form.Item name="operation_mode" label={t("场地属性")}>
                <Select
                  options={[
                    { value: 1, label: t("代管") },
                    { value: 2, label: t("托管") },
                  ]}
                />
              </Form.Item>
            </div>
          </FormSection>
          <FormSection title={t("位置")} icon={<EnvironmentOutlined />}>
            <div className="record-form-grid">
              <Form.Item className="record-form-grid-wide" name="address" label={t("详细地址")}>
                <TextArea rows={2} placeholder={t("请输入详细地址")} />
              </Form.Item>
              <Form.Item name="latitude" label={t("经度")} rules={[{ type: "number", min: -180, max: 180 }]}>
                <InputNumber min={-180} max={180} placeholder={t("可选")} />
              </Form.Item>
              <Form.Item name="longitude" label={t("纬度")} rules={[{ type: "number", min: -90, max: 90 }]}>
                <InputNumber min={-90} max={90} placeholder={t("可选")} />
              </Form.Item>
            </div>
          </FormSection>
          <Form.Item name="id" hidden>
            <Input type="hidden" />
          </Form.Item>
        </Form>
      </Modal>

      {/* Excel上传Modal */}
      <Modal
        title={t("Excel文件导入")}
        open={excelUploadModalVisible && canImport}
        onCancel={hideExcelUploadModal}
        footer={null}
        width={600}
      >
        <ExcelUpload
          onUpload={handleExcelUpload}
          accept=".xlsx,.xls"
          maxSize={10}
          title={t("点击或拖拽Excel文件到此区域上传")}
          description={t("支持.xlsx和.xls格式，文件大小不超过10MB")}
        />
      </Modal>
    </div>
  );
};

export default VenueManagement;
