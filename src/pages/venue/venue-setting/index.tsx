import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CopyOutlined,
  EditOutlined,
  ImportOutlined,
  PlusOutlined,
  SearchOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import type { TableColumnsType } from "antd";
import { Button, Form, Input, InputNumber, message, Modal, Select, Table, Tag } from "antd";
import ExcelUpload from "@/components/excel-upload";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import useAuthRedirect from "@/hooks/useAuthRedirect.ts";
import { useSelector, useSettingsStore } from "@/stores";

import "./toolbar.css";

import { t } from "@/locales";
import ResizableHeaderCell from "@/pages/custody-statistics/statistics/components/ResizableHeaderCell";
import { useMiningPoolList } from "@/pages/mining/hook.ts";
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

const VenueManagement: React.FC = () => {
  useAuthRedirect();
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const [venueNameColumnWidth, setVenueNameColumnWidth] = useState<number>(() => {
    const storedWidth = localStorage.getItem("venue-setting-venue-name-column-width");
    return storedWidth ? Number(storedWidth) || 220 : 220;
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

  const handleModalOk = () => {
    form.validateFields().then((values) => {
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
    });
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
      fixed: "left" as const,
      onHeaderCell: () =>
        ({
          width: venueNameColumnWidth,
          onColumnResize: (nextWidth: number) => {
            setVenueNameColumnWidth(nextWidth);
            localStorage.setItem("venue-setting-venue-name-column-width", String(nextWidth));
          },
        }) as any,
      render: (text: string, record: { id?: any; operation_mode?: number }) => {
        const isHosted = Number(record.operation_mode) === 2;
        return (
          <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", flex: 1, minWidth: 0, gap: 4 }}>
              <Link
                to={`/venue/detail/${record.id}`}
                className="text-blue-500 hover:underline"
                style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {text}
              </Link>
              <Button
                type="text"
                size="small"
                aria-label={t("复制")}
                icon={<CopyOutlined />}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  void handleCopyVenueName(text);
                }}
              />
            </div>
            <Tag
              style={
                isHosted
                  ? {
                      marginInlineEnd: 0,
                      marginLeft: "auto",
                      color: "#2B64CB",
                      background: "#EEF3FF",
                      borderColor: "#B8C8FF",
                    }
                  : {
                      marginInlineEnd: 0,
                      marginLeft: "auto",
                      color: "#C47B16",
                      background: "#FFF7E6",
                      borderColor: "#FFD49F",
                    }
              }
            >
              {isHosted ? t("托管") : t("代管")}
            </Tag>
          </div>
        );
      },
      sorter: (a: Venue, b: Venue) => a.venue_name.localeCompare(b.venue_name),
    },
    {
      title: t("子账户"),
      dataIndex: "pools",
      width: 260,
      render: (pools: Pool[]) => {
        return (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {Array.isArray(pools) &&
              pools.map((pool, idx) => {
                const s = Number(pool?.status ?? -1);
                const operationalStatus =
                  s === 1
                    ? { text: t("活跃"), color: "green" }
                    : s === 0
                      ? { text: t("关机"), color: "red" }
                      : s === 2
                        ? { text: t("已撤场"), color: "orange" }
                        : s === 3
                          ? { text: t("入库"), color: "#1677ff" }
                          : { text: "-", color: "#999" };
                const leaseStatus =
                  pool.account_lease_status === "部分租赁算力" ? "部分租赁" : pool.account_lease_status;
                const shouldHideOperationalStatus =
                  leaseStatus === "待撤场" || leaseStatus === "部分租赁" || leaseStatus === "全部租赁";
                const shouldShowLeaseStatus = leaseStatus && leaseStatus !== "非租赁";
                const leaseStatusColor =
                  leaseStatus === "全部租赁"
                    ? "#7c3aed"
                    : leaseStatus === "部分租赁"
                      ? "#d97706"
                      : leaseStatus === "待撤场"
                        ? "#d9480f"
                        : "#6b7280";
                const leasePower = Number(pool.leased_power);
                const leasePowerText =
                  leaseStatus === "部分租赁" && pool.leased_power != null && Number.isFinite(leasePower)
                    ? t("租赁算力 {{value}}", { value: `${leasePower.toFixed(2)} P` })
                    : "";
                return (
                  <span
                    key={`${pool.pool_id}-${idx}`}
                    style={{ display: "flex", alignItems: "center", gap: 8, lineHeight: 1.4, width: "100%" }}
                  >
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        color: "#333",
                      }}
                    >
                      {pool.pool_name}
                    </span>
                    <span
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-end",
                        flexShrink: 0,
                      }}
                    >
                      {!shouldHideOperationalStatus ? (
                        <span style={{ color: operationalStatus.color, fontSize: 12 }}>
                          {operationalStatus.text}
                        </span>
                      ) : null}
                      {shouldShowLeaseStatus ? (
                        <>
                          <span style={{ color: leaseStatusColor, fontSize: 12 }}>{t(leaseStatus)}</span>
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
          <span className="whitespace-nowrap tabular-nums">
            {longitude != null ? (
              <span style={{ color: "#d97706" }}>{formatCoordinate(longitude, "E", "W")}</span>
            ) : null}
            {latitude != null && longitude != null ? ", " : ""}
            {latitude != null ? (
              <span style={{ color: "#1677ff" }}>{formatCoordinate(latitude, "N", "S")}</span>
            ) : null}
          </span>
        );
      },
    },
  ];
  if (canEdit) {
    columns.push({
      title: t("操作"),
      key: "action",
      width: 72,
      align: "center",
      fixed: "right",
      render: (_, record) => (
        <Button
          type="link"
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
    <div className="venue-list min-w-0 rounded-lg bg-white p-4 shadow-sm">
      <div className="event-log-toolbar event-log-filters venue-list__toolbar mb-4" role="search">
        <Input
          size="middle"
          className="venue-list__search"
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
        <div className="venue-list__options">
          <Select<number[]>
            size="middle"
            className="venue-list__attribute"
            mode="multiple"
            maxTagCount="responsive"
            aria-label={t("场地属性")}
            placeholder={t("场地属性")}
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
          <Select<PoolStatusFilter[]>
            size="middle"
            className="venue-list__status"
            mode="multiple"
            maxTagCount="responsive"
            aria-label={t("按状态筛选")}
            placeholder={t("按状态筛选")}
            allowClear
            value={poolStatuses}
            onChange={(values) => {
              setPoolStatuses(values);
              setCurrentPage(1);
            }}
          >
            <Option value={1}>
              <span
                style={{
                  display: "inline-block",
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  backgroundColor: "green",
                  marginRight: 6,
                }}
              />
              {t("活跃")}
            </Option>
            <Option value={0}>
              <span
                style={{
                  display: "inline-block",
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  backgroundColor: "red",
                  marginRight: 6,
                }}
              />
              {t("关机")}
            </Option>
            <Option value={2}>
              <span
                style={{
                  display: "inline-block",
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  backgroundColor: "#9CA3AF",
                  marginRight: 6,
                }}
              />
              {t("已撤场")}
            </Option>
            <Option value="待撤场">
              <span style={{ color: "#d9480f" }}>{t("待撤场")}</span>
            </Option>
            <Option value="部分租赁">
              <span style={{ color: "#d97706" }}>{t("部分租赁")}</span>
            </Option>
            <Option value="全部租赁">
              <span style={{ color: "#7c3aed" }}>{t("全部租赁")}</span>
            </Option>
          </Select>
          <Button
            size="middle"
            icon={<SyncOutlined />}
            loading={venuesQuery.isFetching || mainPoolsQuery.isFetching || backupPoolsQuery.isFetching}
            onClick={() =>
              Promise.all([venuesQuery.refetch(), mainPoolsQuery.refetch(), backupPoolsQuery.refetch()])
            }
          >
            {t("刷新")}
          </Button>
        </div>
        {(canCreate || canImport) && (
          <div className="venue-list__actions">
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
        className="[&_.ant-table-thead>tr>th]:!py-2 [&_.ant-table-tbody>tr:not(.ant-table-measure-row)>td]:!py-2"
        components={{ header: { cell: ResizableHeaderCell } }}
        columns={columns}
        dataSource={filteredVenues}
        rowKey="id"
        scroll={{ x: "max-content" }}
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

      <Modal
        title={currentVenue ? t("编辑场地") : t("新增场地")}
        open={isModalVisible && (currentVenue ? canEdit : canCreate)}
        onOk={handleModalOk}
        onCancel={handleModalCancel}
        width={600}
        footer={[
          <Button key="back" onClick={handleModalCancel}>
            {t("取消")}
          </Button>,
          <Button
            key="submit"
            type="primary"
            loading={newMutation.isPending || updateMutation.isPending}
            onClick={handleModalOk}
          >
            {t("提交审核")}
          </Button>,
        ]}
      >
        <Form form={form} layout="vertical" initialValues={currentVenue || undefined}>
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
          <Form.Item name="operation_mode" label={t("场地属性")} initialValue={1}>
            <Select>
              <Option value={1}>{t("代管")}</Option>
              <Option value={2}>{t("托管")}</Option>
            </Select>
          </Form.Item>
          <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
            <Form.Item name="latitude" label={t("经度")} rules={[{ type: "number", min: -180, max: 180 }]}>
              <InputNumber min={-180} max={180} placeholder={t("可选")} style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="longitude" label={t("纬度")} rules={[{ type: "number", min: -90, max: 90 }]}>
              <InputNumber min={-90} max={90} placeholder={t("可选")} style={{ width: "100%" }} />
            </Form.Item>
          </div>
          <Form.Item name="address" label={t("详细地址")}>
            <TextArea rows={3} placeholder={t("请输入详细地址")} />
          </Form.Item>
          {/* 添加 ID 字段 */}
          <Form.Item name="id" label={t("场地ID")} style={{ display: "none" }}>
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
