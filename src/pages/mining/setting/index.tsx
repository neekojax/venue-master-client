import { useCallback, useEffect, useMemo, useState } from "react";
import { FaAdn, FaFish } from "react-icons/fa6";
import { Link, useSearchParams } from "react-router-dom";
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  EllipsisOutlined,
  ExportOutlined,
  FormOutlined,
  ImportOutlined,
  LinkOutlined,
  RedoOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { CaretDownOutlined, CaretUpOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Col,
  DatePicker,
  Dropdown,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Radio,
  Row,
  Select,
  Spin,
  Switch,
  Tag,
  Tooltip,
} from "antd";
import dayjs, { Dayjs } from "dayjs";
import ActionButton, { ActionButtonMode } from "@/components/action-button";
import EditTable from "@/components/edit-table";
import { FavoriteButton } from "@/components/FavoriteButton";
import { accountNotices, AccountReviewCell } from "./pending-account";
import { ROUTE_PATHS } from "@/constants/common";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import useAuthRedirect from "@/hooks/useAuthRedirect.ts";
// import PoolSwitcher from "./components/select.tsx";
import { useSelector, useSettingsStore } from "@/stores";
import { exportMiningPoolListToExcel } from "@/utils/excel.ts";
import { getShortenedLink } from "@/utils/short-link.ts";

import { useSubmissionReceipt } from "@/pages/reviews/my-submissions";
import { usePendingSubmissions } from "@/pages/reviews/use-pending-submissions";

const { Option } = Select;
import ExcelUpload from "@/components/excel-upload";

import { t } from "@/locales";
import ResizableHeaderCell from "@/pages/custody-statistics/statistics/components/ResizableHeaderCell";
import { submitBackupPool, uploadMiningPoolExcel } from "@/pages/mining/api.tsx";
import EditForm, { CoolingModeField } from "@/pages/mining/components/edit-form.tsx";
import {
  useAssetPoolRecordRebuild,
  useAssetSiteInfoList,
  useAssetSiteInfoUpdateMapping,
  useMiningPoolDelete,
  useMiningPoolList,
  useMiningPoolNew,
  useMiningPoolUpdate,
} from "@/pages/mining/hook.ts";
import { AccountLeaseStatus, AssetSiteInfo, MiningPool, MiningPoolUpdate } from "@/pages/mining/type.tsx";
import { useVenueList } from "@/pages/venue/hook/hook.ts";

const emptyData = {
  name: "",
  pool_type: "",
  country: "",
  owner_type: 2,
  status: 0, // 状态：0 关机，1 活跃，2 已撤场，3 入库
  // pool_category: "",
  is_overclocked: 0,
  overclock_hashrate_per_machine: null,
  // energy_ratio: 0,
  // basic_hosting_fee: 0,
  master_link: "",
  backup_link: "",
};

/** 表头统一处理：放得下完整显示，放不下单行省略号，鼠标移入 Tooltip 显示全称 */
function headerTitle(text: string) {
  return (
    <Tooltip title={text} mouseEnterDelay={0.2}>
      <span className="block truncate">{text}</span>
    </Tooltip>
  );
}

const StoragePrefix = "mining-setting";
const LEASE_STATUS_PARTIAL = "部分租赁" as const;
const LEASE_STATUS_FULL = "全部租赁" as const;
const LEASE_STATUS_PARTIAL_POWER = "部分租赁算力" as const;
const LEASE_STATUS_NONE = "非租赁" as const;
const LEASE_STATUS_PENDING_REMOVAL = "待撤场" as const;
const ASSET_SWITCH_ENABLED_FILTER = "资产接管已开启" as const;

type StatusFilterValue =
  | number
  | typeof LEASE_STATUS_PARTIAL
  | typeof LEASE_STATUS_FULL
  | typeof LEASE_STATUS_PENDING_REMOVAL
  | typeof ASSET_SWITCH_ENABLED_FILTER
  | null;

const LEASE_STATUS_COLOR_MAP: Record<AccountLeaseStatus, string> = {
  全部租赁: "#7c3aed",
  部分租赁: "#d97706",
  部分租赁算力: "#0891b2",
  非租赁: "#6b7280",
  待撤场: "#d9480f",
};

const copyText = async (text: string) => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = text;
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

const getOperationalStatusMeta = (status?: number) => {
  if (status === 1) {
    return { text: t("活跃"), color: "green" };
  }
  if (status === 0) {
    return { text: t("关机"), color: "red" };
  }
  if (status === 2) {
    return { text: t("已撤场"), color: "orange" };
  }
  if (status === 3) {
    return { text: t("入库"), color: "#1677ff" };
  }
  return { text: "-", color: "#999" };
};

const formatLeasePower = (leasedPower?: number | null) => {
  if (leasedPower == null || Number.isNaN(Number(leasedPower))) {
    return "";
  }

  return `${Number(leasedPower).toFixed(2)} P`;
};

type MiningPoolTableRow = {
  key: number;
  pool_id: number;
  venue_id: number;
  venue_name: string;
  pool_name: string;
  country?: string;
  hosted_machine?: number;
  status?: number;
  pool_category?: string;
  can_add_backup?: boolean;
  pool_type?: string;
  operation_mode?: number;
  owner_type?: number;
  theoretical_hashrate?: number | string;
  is_overclocked?: number | null;
  overclock_hashrate_per_machine?: number | null;
  leased_power?: number | null;
  heat_diss_mode?: number;
  link?: string;
  collection?: 0 | 1;
  asset_site_bound?: boolean;
  asset_switch_enabled?: number;
  asset_switch_at?: string;
  account_lease_status?: AccountLeaseStatus;
};

export default function MiningSettingPage() {
  useAuthRedirect();

  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const [params] = useSearchParams();
  const linkedPoolId = params.get("poolId");
  const linkedOrganization = params.get("organization");
  const { allows } = useOrganizationPermissions();
  const showReceipt = useSubmissionReceipt();
  // const SortIcon = ({ order }: { order: "ascend" | "descend" | null }) => {
  //   if (order === "ascend") {
  //     return <CaretUpOutlined style={{ fontSize: 10, marginLeft: 4 }} />;
  //   }
  //   if (order === "descend") {
  //     return <CaretDownOutlined style={{ fontSize: 10, marginLeft: 4 }} />;
  //   }
  //   // 未排序状态
  //   return (
  //     <span style={{ marginLeft: 4, color: "#ccc", fontSize: 10 }}>
  //       ▲▼
  //     </span>
  //   );
  // };

  const ACTIVE_COLOR = "#1677ff";
  const INACTIVE_COLOR = "#ccc";

  const SortIcon = ({ order }: { order: "ascend" | "descend" | null }) => {
    return (
      <span
        style={{
          display: "inline-flex",
          flexDirection: "column",
          marginLeft: 14,
          lineHeight: 0.8,
        }}
      >
        <CaretUpOutlined
          style={{
            fontSize: 12,
            color: order === "ascend" ? ACTIVE_COLOR : INACTIVE_COLOR,
          }}
        />
        <CaretDownOutlined
          style={{
            fontSize: 12,
            color: order === "descend" ? ACTIVE_COLOR : INACTIVE_COLOR,
            marginTop: -4,
          }}
        />
      </span>
    );
  };

  const [hashrateSortOrder, setHashrateSortOrder] = useState<"ascend" | "descend" | null>(null);
  const [venueNameColumnWidth, setVenueNameColumnWidth] = useState<number>(() => {
    const storedWidth = localStorage.getItem("mining-setting-venue-name-column-width");
    return storedWidth ? Number(storedWidth) || 200 : 200;
  });

  const [preferredCategory, setPoolCategoryType] = useState<string>(() => {
    // 矿池类别是与后端约定的数据值，必须保持中文，不随界面语言切换
    const saved = localStorage.getItem(`${StoragePrefix}_poolCategory`);
    return saved === "主矿池" || saved === "备用矿池" ? saved : "主矿池";
  });

  const linkedCategory = params.get("poolCategory") === "备用矿池" ? "备用矿池" : "主矿池";
  const poolCategory = linkedPoolId === null ? preferredCategory : linkedCategory;
  const {
    data: poolsData,
    isLoading: isLoadingPools,
    isError: poolsFailed,
  } = useMiningPoolList(poolType, poolCategory);
  const [backupRow, setBackupRow] = useState<MiningPoolTableRow | null>(null);
  const [backupForm] = Form.useForm<{ link: string }>();
  const [submittingBackup, setSubmittingBackup] = useState(false);
  const [isAssetBindModalOpen, setIsAssetBindModalOpen] = useState(false);
  const [assetBindingRow, setAssetBindingRow] = useState<MiningPoolTableRow | null>(null);
  const [selectedAssetSiteId, setSelectedAssetSiteId] = useState<number | undefined>();
  const [assetSwitchEnabled, setAssetSwitchEnabled] = useState<number>(0);
  const [assetSwitchAt, setAssetSwitchAt] = useState<Dayjs | null | undefined>(undefined);
  const { data: assetSiteInfoData, isLoading: isLoadingAssetSiteInfo } = useAssetSiteInfoList();
  const assetSiteMappingMutation = useAssetSiteInfoUpdateMapping();
  const assetPoolRecordRebuildMutation = useAssetPoolRecordRebuild();

  const [tableData, setTableData] = useState<any>([]);
  const [showCollectionOnly, setShowCollectionOnly] = useState(() => {
    // 初始化时从 localStorage 取值
    return localStorage.getItem("showCollectionOnly") === "true";
  });

  // 当值变化时写入 localStorage
  useEffect(() => {
    localStorage.setItem("showCollectionOnly", String(showCollectionOnly));
  }, [showCollectionOnly]);

  const newMutation = useMiningPoolNew();
  const updateMutation = useMiningPoolUpdate();
  const deleteMutation = useMiningPoolDelete();

  const [searchTerm, setSearchTerm] = useState(""); // 新增搜索状态;
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>(null); // 状态筛选
  const [operationModeFilter, setOperationModeFilter] = useState<number | null>(null);
  const [ownerTypeFilter, setOwnerTypeFilter] = useState<number | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [excelUploadModalVisible, setExcelUploadModalVisible] = useState(false);
  const [currentRow, setCurrentRow] = useState<MiningPoolUpdate | null>(null);
  const [editableKey, setEditableRowKey] = useState<number>(0);
  const [rebuildingPoolId, setRebuildingPoolId] = useState<number | null>(null);

  const { data: venueList } = useVenueList(poolType);

  const [form] = Form.useForm();
  const assetSiteList: AssetSiteInfo[] = useMemo(
    () => assetSiteInfoData?.data?.list ?? [],
    [assetSiteInfoData],
  );
  const currentBoundAssetSite = assetBindingRow
    ? assetSiteList.find(
        (item) =>
          Number(item.venue_id) === Number(assetBindingRow.venue_id) &&
          Number(item.pool_id) === Number(assetBindingRow.pool_id),
      )
    : undefined;

  useEffect(() => {
    if (!isAssetBindModalOpen || !currentBoundAssetSite) return;

    setSelectedAssetSiteId((prev) => prev ?? currentBoundAssetSite.id);
  }, [currentBoundAssetSite, isAssetBindModalOpen]);

  useEffect(() => {
    if (!isAssetBindModalOpen) return;

    const selectedSite = assetSiteList.find((item) => Number(item.id) === Number(selectedAssetSiteId));
    if (!selectedSite) {
      setAssetSwitchEnabled(0);
      setAssetSwitchAt(undefined);
      return;
    }

    setAssetSwitchEnabled(Number(selectedSite.asset_switch_enabled ?? 0));
    setAssetSwitchAt(selectedSite.asset_switch_at ? dayjs(selectedSite.asset_switch_at) : null);
  }, [assetSiteList, isAssetBindModalOpen, selectedAssetSiteId]);

  const showModal = (record: any) => {
    setCurrentRow(record);
    setEditableRowKey(record.key);
    // form.setFieldsValue(record);
    setIsModalOpen(true);
  };

  type FieldType = {
    key?: number;
    id?: number;
    venue_id: number;
    pool_name?: string;
    pool_type?: string;
    status?: number;
    country?: string;
    owner_type?: number;
    pool_category?: string;
    is_overclocked?: number;
    overclock_hashrate_per_machine?: number | null;
    // energy_ratio?: number;
    // basic_hosting_fee?: number;
    heat_diss_mode?: number;
    link?: string;
  };

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      if (!currentRow) return;
      await handleSave(editableKey, { ...values, id: currentRow.id });
      setIsModalOpen(false);
      form.resetFields();
    } catch (error) {
      if (!(error as { errorFields?: unknown[] }).errorFields) {
        message.error(t("更新失败: {{message}}", { message: (error as Error).message }));
      }
    }
  };
  // const filteredData = tableData
  //   .filter((item) => {
  //     const matchesSearch = Object.values(item).some((value) =>
  //       String(value).toLowerCase().includes(searchTerm.toLowerCase()),
  //     );

  //     const matchesCollection = !showCollectionOnly || item.collection === 1;
  //     const matchesStatus = statusFilter === null || item.status === statusFilter;

  //     return matchesSearch && matchesCollection && matchesStatus;
  //   })
  //   .sort((a, b) => {
  //     // ① 先按算力排序（如果有）
  //     if (hashrateSortOrder) {
  //       const diff =
  //         Number(a.theoretical_hashrate) -
  //         Number(b.theoretical_hashrate);
  //       return hashrateSortOrder === "ascend" ? diff : -diff;
  //     }

  //     // ② 默认按场地名排序
  //     return a.venue_name.localeCompare(b.venue_name);
  //   });

  const handleCancel = () => {
    setIsModalOpen(false);
  };

  const openAssetBindModal = (record: MiningPoolTableRow) => {
    if (record.pool_category !== "主矿池") {
      message.warning(t("只能为主矿池绑定资产系统场地"));
      return;
    }

    setAssetBindingRow(record);
    setSelectedAssetSiteId(undefined);
    setAssetSwitchEnabled(0);
    setAssetSwitchAt(undefined);
    setIsAssetBindModalOpen(true);
  };

  const closeAssetBindModal = () => {
    setIsAssetBindModalOpen(false);
    setAssetBindingRow(null);
    setSelectedAssetSiteId(undefined);
    setAssetSwitchEnabled(0);
    setAssetSwitchAt(undefined);
  };

  const handleRebuildAssetHistory = useCallback(
    async (record: MiningPoolTableRow) => {
      if (record.pool_category !== "主矿池") {
        message.warning(t("仅主矿池支持重建资产变更历史"));
        return;
      }

      setRebuildingPoolId(record.pool_id);
      try {
        await assetPoolRecordRebuildMutation.mutateAsync({
          venue_id: record.venue_id,
          pool_id: record.pool_id,
        });
        message.success(t("已触发 {{pool_name}} 的资产变更历史重建", { pool_name: record.pool_name }));
      } catch (error) {
        message.error((error as Error).message || t("重建资产变更历史失败"));
      } finally {
        setRebuildingPoolId(null);
      }
    },
    [assetPoolRecordRebuildMutation],
  );

  const handleDelete = useCallback(
    async (recordId: number): Promise<void> => {
      try {
        const result = await deleteMutation.mutateAsync(recordId);
        showReceipt(result.data.review_id);
      } catch (error) {
        message.error(t("删除记录失败: {{message}}", { message: (error as Error).message }));
        throw error;
      }
    },
    [deleteMutation, showReceipt],
  );

  const handleAssetSiteBind = async () => {
    if (!assetBindingRow) {
      message.warning(t("未找到当前账户信息"));
      return;
    }

    if (!selectedAssetSiteId) {
      message.warning(t("请选择资产系统场地"));
      return;
    }

    try {
      const result = await assetSiteMappingMutation.mutateAsync({
        id: selectedAssetSiteId,
        venue_id: Number(assetBindingRow.venue_id),
        pool_id: Number(assetBindingRow.pool_id),
        asset_switch_enabled: Number(assetSwitchEnabled ?? 0),
        asset_switch_at: assetSwitchAt ? dayjs(assetSwitchAt).format("YYYY-MM-DD HH:mm:ss") : "",
      });

      setTableData((prev: MiningPoolTableRow[]) =>
        prev.map((item) => (item.key === assetBindingRow.key ? { ...item, asset_site_bound: true } : item)),
      );
      message.success(t("已绑定资产场地：{{value}}", { value: result?.data?.name ?? selectedAssetSiteId }));
      closeAssetBindModal();
    } catch (error: any) {
      message.error(t("绑定失败: {{message}}", { message: error.message }));
    }
  };
  const StatusColumn = ({
    status,
    accountLeaseStatus,
    leasedPower,
  }: {
    status?: number;
    accountLeaseStatus?: AccountLeaseStatus;
    leasedPower?: number | null;
  }) => {
    const operationalStatus = getOperationalStatusMeta(status);
    const shouldHideOperationalStatus =
      accountLeaseStatus === LEASE_STATUS_PENDING_REMOVAL ||
      accountLeaseStatus === LEASE_STATUS_PARTIAL ||
      accountLeaseStatus === LEASE_STATUS_FULL;
    const shouldShowLeaseStatus = accountLeaseStatus && accountLeaseStatus !== LEASE_STATUS_NONE;
    const leasePowerText =
      accountLeaseStatus === LEASE_STATUS_PARTIAL && formatLeasePower(leasedPower)
        ? t("租赁算力 {{value}}", { value: formatLeasePower(leasedPower) })
        : "";

    return (
      <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.4 }}>
        {!shouldHideOperationalStatus ? (
          <span style={{ color: operationalStatus.color }}>{operationalStatus.text}</span>
        ) : null}
        {shouldShowLeaseStatus ? (
          <div className="flex flex-col gap-0.5">
            <span style={{ color: LEASE_STATUS_COLOR_MAP[accountLeaseStatus], fontSize: 12 }}>
              {t(accountLeaseStatus)}
            </span>
            {leasePowerText && <span className="text-xs text-gray-500 tabular-nums">{leasePowerText}</span>}
          </div>
        ) : null}
      </div>
    );
  };

  useEffect(() => {
    if (poolsData && poolsData.data) {
      const newData = poolsData.data.map(
        (
          item: {
            id: any;
            venue_info?: { id: any; venue_name: any; operation_mode?: any };
            venue_name: any;
            venue_id: any;
            pool_name: any;
            country: any;
            owner_type: any;
            hosted_machine: any;
            status: any;
            pool_category: any;
            can_add_backup?: boolean;
            pool_type: string;
            operation_mode: any;
            theoretical_hashrate: any;
            is_overclocked: any;
            overclock_hashrate_per_machine: any;
            leased_power: any;
            asset_site_bound: any;
            asset_switch_enabled?: any;
            asset_switch_at?: any;
            // energy_ratio: any;
            // basic_hosting_fee: any;
            heat_diss_mode: any;
            link: any;
            collection: any;
            account_lease_status: AccountLeaseStatus;
          },
          index: any,
        ) => {
          // @ts-ignore
          const venueId = Number(item.venue_info.id);
          const poolId = Number(item.id);
          const matchedAssetSite = assetSiteList.find(
            (assetSite) => Number(assetSite.venue_id) === venueId && Number(assetSite.pool_id) === poolId,
          );

          return {
            serialNumber: index + 1,
            key: item.id, // 使用 ID 作为唯一 key
            pool_id: item.id,
            venue_id: venueId,
            // @ts-ignore
            venue_name: item.venue_info.venue_name,
            pool_name: item.pool_name,
            country: item.country,
            owner_type: Number(item.owner_type ?? 2),
            hosted_machine: item.hosted_machine,
            status: item.status,
            pool_category: item.pool_category,
            can_add_backup: item.can_add_backup === true,
            pool_type: item.pool_type,
            // operation_mode 属于场地信息；兼容后端平铺返回该字段的情况。
            operation_mode: Number(item.venue_info?.operation_mode ?? item.operation_mode ?? 1),
            theoretical_hashrate: item.theoretical_hashrate,
            is_overclocked: item.is_overclocked,
            overclock_hashrate_per_machine: item.overclock_hashrate_per_machine,
            leased_power: item.leased_power,
            asset_site_bound: Boolean(item.asset_site_bound),
            asset_switch_enabled: Number(
              item.asset_switch_enabled ?? matchedAssetSite?.asset_switch_enabled ?? 0,
            ),
            asset_switch_at: item.asset_switch_at ?? matchedAssetSite?.asset_switch_at,
            // energy_ratio: item.energy_ratio,
            // basic_hosting_fee: item.basic_hosting_fee,
            heat_diss_mode: item.heat_diss_mode,
            link: item.link,
            collection: item.collection,
            // 两种接口值统一按“部分租赁”展示和筛选。
            account_lease_status:
              item.account_lease_status === LEASE_STATUS_PARTIAL_POWER
                ? LEASE_STATUS_PARTIAL
                : item.account_lease_status,
          };
        },
      );
      setTableData(newData); // 设置表格数据源
    }
    if (isModalOpen) {
      //console.log("56565", currentRow?.id);
      form.setFieldsValue(currentRow); // 设置表单初始值
    }
  }, [assetSiteList, poolsData, currentRow, editableKey]);

  const canCreate = allows("mining-account:create");
  const canEdit = allows("mining-account:update");
  const isMainCategory = poolCategory === "主矿池";
  const mayDeleteAccount = allows("mining-account:delete");
  const canDelete = isMainCategory && mayDeleteAccount;
  const showBackupAction =
    canCreate &&
    isMainCategory &&
    tableData.some((row: MiningPoolTableRow) => row.pool_type === poolType && row.can_add_backup);
  const showMyChanges = canEdit || mayDeleteAccount || canCreate;
  const pending = usePendingSubmissions({
    module: "mining-account",
    organization: poolType,
    enabled: showMyChanges,
  });
  const notices = useMemo(
    () => accountNotices(pending.data ?? [], canEdit, mayDeleteAccount, canCreate),
    [pending.data, canEdit, mayDeleteAccount, canCreate],
  );
  const canBindAssetSite = isMainCategory && allows("asset-site:manage");
  const canRebuildHistory = isMainCategory && allows("asset-pool-record:manage");
  const showAssetActions = canBindAssetSite || canRebuildHistory;

  const columns = useMemo(
    () => [
      {
        // title: "序号", // 使用英文标题
        dataIndex: "serialNumber",
        key: "serialNumber",
        width: 40,
        render: (_: any, record: { serialNumber?: any; link?: any }) => {
          const { link } = record;
          // 根据 observer_link 内容返回不同的图标
          if (link.includes("antpool")) {
            return <FaAdn style={{ color: "green", fontSize: 16 }} />;
          } else if (link.includes("f2pool")) {
            return <FaFish style={{ color: "orange", fontSize: 16 }} />;
          } else {
            return <span>{record.serialNumber}</span>; // 如果没有匹配，则返回序号
          }
        },
      },
      {
        title: headerTitle(t("场地")),
        dataIndex: "venue_name",
        key: "venue_name",
        width: venueNameColumnWidth,
        onHeaderCell: () =>
          ({
            width: venueNameColumnWidth,
            onColumnResize: (nextWidth: number) => {
              setVenueNameColumnWidth(nextWidth);
              localStorage.setItem("mining-setting-venue-name-column-width", String(nextWidth));
            },
          }) as any,
        // render: (text: any) => <span style={{ color: "#333" }}>{text}</span>,
        render: (text: string, record: { venue_id?: any; collection?: any }) => {
          const isSpecialVenue = text === "Arct-HF01-J XP-AR-US"; // 判断是否为特殊场地
          return (
            <Tooltip
              title={text}
              placement="top"
              overlayInnerStyle={{ color: "white" }}
              style={{ color: "white" }}
            >
              {/* <div
                style={{
                  width: "100%",
                  overflow: "hidden",
                  color: isSpecialVenue ? "red" : "#333", // 特殊场地字体颜色为红色
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  fontWeight: isSpecialVenue ? "bold" : "normal", // 加粗特殊场地
                }}
              > */}
              {/* {text} */}
              {/* <Link to={`/venue/detail/${record.venue_id}`} className="text-blue-500 hover:underline"> */}
              {/* {text}
                </Link>
                {isSpecialVenue && (
                  <Tag color="red" style={{ marginLeft: 2 }}>
                    补充
                  </Tag>
                )} */}
              {/* </div> */}

              <div
                style={{
                  width: "90%",
                  display: "flex", // ✅ 改成 flex 布局
                  alignItems: "center",
                  overflow: "hidden",
                  color: isSpecialVenue ? "red" : "#333",
                  fontWeight: isSpecialVenue ? "bold" : "normal",
                }}
              >
                {/* 场地名 + 跳转 */}
                <Link
                  to={`/venue/detail/${record.venue_id}`}
                  className="text-blue-500 hover:underline"
                  style={{
                    flex: 1, // ✅ 占满剩余空间
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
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
                    void copyText(text);
                  }}
                />

                {/* 收藏按钮 */}
                <FavoriteButton
                  venueId={record.venue_id}
                  defaultFavorite={record.collection}
                  onChange={(newCollection: 0 | 1) => {
                    setTableData((prev: any) =>
                      prev.map((item: any) =>
                        item.venue_id === record.venue_id ? { ...item, collection: newCollection } : item,
                      ),
                    );
                  }}
                />

                {/* 特殊场地标记 */}
                {isSpecialVenue && (
                  <Tag color="red" style={{ marginLeft: 4 }}>
                    {t("补充")}
                  </Tag>
                )}
              </div>
            </Tooltip>
          );
        },
      },
      {
        title: headerTitle(t("场地属性")),
        dataIndex: "operation_mode",
        key: "operation_mode",
        width: 100,
        render: (value: number | undefined) => {
          const isHosted = Number(value) === 2;
          return (
            <Tag
              style={
                isHosted
                  ? { marginInlineEnd: 0, color: "#2B64CB", background: "#EEF3FF", borderColor: "#B8C8FF" }
                  : { marginInlineEnd: 0, color: "#C47B16", background: "#FFF7E6", borderColor: "#FFD49F" }
              }
            >
              {isHosted ? t("托管") : t("代管")}
            </Tag>
          );
        },
      },
      {
        title: headerTitle(t("子账户")),
        dataIndex: "pool_name",
        key: "pool_name",
        width: 200,
        // render: (text: any) => <span style={{ color: "#333" }}>{text}</span>,
        render: (text: any, record: { venue_id?: any; pool_id?: any; owner_type?: number }) => {
          const ownerType = Number(record.owner_type ?? 2);
          const ownerMeta =
            ownerType === 0
              ? { label: t("自营"), color: "#2F8F5B", background: "#F0FFF4", borderColor: "#B7E4C7" }
              : ownerType === 1
                ? { label: t("客户"), color: "#7C5CC4", background: "#F6F0FF", borderColor: "#D8C4FF" }
                : { label: t("合资"), color: "#C47B16", background: "#FFF7E6", borderColor: "#FFD49F" };

          return (
            // render: (text: any) => (
            <Tooltip
              title={text}
              placement="top"
              overlayInnerStyle={{ color: "white" }}
              style={{ color: "white" }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  width: "100%",
                  overflow: "hidden",
                  color: "#333",
                }}
              >
                <Link
                  to={ROUTE_PATHS.miningDetail(record.venue_id, record.pool_id)}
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
                    void copyText(text);
                  }}
                />
                <Tag
                  style={{
                    marginInlineEnd: 0,
                    marginLeft: "auto",
                    color: ownerMeta.color,
                    background: ownerMeta.background,
                    borderColor: ownerMeta.borderColor,
                  }}
                >
                  {ownerMeta.label}
                </Tag>
              </div>
            </Tooltip>
          );
        },
      },
      {
        title: headerTitle(t("所属国家")),
        dataIndex: "country",
        key: "country",
        width: 75,
      },
      {
        title: headerTitle(t("托管机器")),
        dataIndex: "hosted_machine",
        key: "hosted_machine",
        width: 90,
        align: "right",
        render: (value: number | null) => (
          <span className="tabular-nums">{value == null ? "-" : Number(value).toLocaleString()}</span>
        ),
      },
      {
        title: headerTitle(t("状态")),
        dataIndex: "status",
        key: "status",
        width: 90,
        render: (
          _text: any,
          record: {
            status?: number;
            account_lease_status?: AccountLeaseStatus;
            leased_power?: number | null;
          },
        ) => (
          <StatusColumn
            status={record.status}
            accountLeaseStatus={record.account_lease_status}
            leasedPower={record.leased_power}
          />
        ),
      },
      {
        title: (
          <span
            style={{ cursor: "pointer" }}
            onClick={() => {
              setHashrateSortOrder((prev) => (prev === "ascend" ? "descend" : "ascend"));
            }}
          >
            <span>{t("理论算力(PH/s)")}</span>
            <SortIcon order={hashrateSortOrder} />
          </span>
        ),
        dataIndex: "theoretical_hashrate",
        key: "theoretical_hashrate",
        width: 115,
        align: "right",
        render: (value: number | null) => (
          <span className="tabular-nums">{value == null ? "-" : Number(value).toFixed(2)}</span>
        ),
      },
      {
        title: headerTitle(t("是否变频")),
        dataIndex: "is_overclocked",
        key: "is_overclocked",
        width: 80,
        render: (value: number | null | undefined) => {
          if (value === 1) {
            return <Tag color="processing">{t("是")}</Tag>;
          }
          if (value === 0) {
            return <Tag color="default">{t("否")}</Tag>;
          }
          return <span>-</span>;
        },
      },
      {
        title: headerTitle(t("变频单机算力")),
        dataIndex: "overclock_hashrate_per_machine",
        key: "overclock_hashrate_per_machine",
        width: 90,
        align: "right",
        render: (value: number | null | undefined) => {
          if (value == null) {
            return <span>-</span>;
          }
          return <span className="tabular-nums">{Number(value).toFixed(2)}</span>;
        },
      },
      // {
      //   title: "理论算力(PH/s)",
      //   dataIndex: "theoretical_hashrate",
      //   key: "theoretical_hashrate",
      //   width: 140,
      //   sorter: (a: any, b: any) => {
      //     // 直接比较数值
      //     return a.theoretical_hashrate - b.theoretical_hashrate; // 返回值用于升序排序
      //   },
      // },
      // {
      //   title: "能耗比(J/T)",
      //   dataIndex: "energy_ratio",
      //   key: "energy_ratio",
      //   width: 120,
      // },
      // {
      //   title: "托管费($/kwh)",
      //   dataIndex: "basic_hosting_fee",
      //   key: "basic_hosting_fee",
      //   width: 120,
      // },
      {
        title: headerTitle(t("散热模式")),
        dataIndex: "heat_diss_mode",
        key: "heat_diss_mode",
        width: 120,
        render: (value: number) => {
          if (value === 1) {
            return <Tag color="green">{t("风冷")}</Tag>;
          }
          if (value === 2) {
            return <Tag color="geekblue">{t("水冷")}</Tag>;
          }
          return <Tag color="default">{value === 0 ? t("其他") : t("未知")}</Tag>;
        },
      },
      {
        title: headerTitle(`${t("资产接管")} / ${t("生效时间")}`),
        dataIndex: "asset_switch_enabled",
        key: "asset_switch_enabled",
        width: 160,
        render: (enabled: number | undefined, record: MiningPoolTableRow) => {
          if (Number(enabled) !== 1) return <span>-</span>;

          const value = record.asset_switch_at;
          const effectiveAt = value ? dayjs(value) : null;
          const validTime = effectiveAt !== null && effectiveAt.isValid();
          const effective = validTime && !effectiveAt.isAfter(dayjs());
          const timeText = validTime ? effectiveAt.format("YYYY-MM-DD HH:mm:ss") : value || t("未设置");
          const status = validTime ? (effective ? t("已生效") : t("待生效")) : t("已开启");
          const description = validTime
            ? `${t("已开启")} · ${status} · ${timeText}`
            : `${status} · ${timeText}`;
          return (
            <Tooltip title={description} trigger={["hover", "focus"]}>
              <span tabIndex={0} className="flex min-w-0 items-center gap-1 whitespace-nowrap text-xs">
                {validTime ? (
                  <>
                    {effective ? (
                      <CheckCircleOutlined aria-hidden className="shrink-0 text-green-700" />
                    ) : (
                      <ClockCircleOutlined aria-hidden className="shrink-0 text-amber-700" />
                    )}
                    <span className="sr-only">{status}</span>
                  </>
                ) : (
                  <Tag color="blue" className="!m-0">
                    {status}
                  </Tag>
                )}
                <span className="truncate tabular-nums text-slate-600">{timeText}</span>
              </span>
            </Tooltip>
          );
        },
      },
      {
        title: headerTitle(t("链接")),
        dataIndex: "link",
        key: "link",
        width: 160,
        render: (link: string) => (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "#1E90FF", fontSize: 12 }}
              title={link}
            >
              {link.length > 40 ? getShortenedLink(link) : link}
            </a>
            <Tooltip title={t("复制链接")} placement="top">
              <a
                onClick={async (e) => {
                  e.preventDefault();
                  try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                      await navigator.clipboard.writeText(link);
                    } else {
                      const textarea = document.createElement("textarea");
                      textarea.value = link;
                      document.body.appendChild(textarea);
                      textarea.select();
                      document.execCommand("copy");
                      document.body.removeChild(textarea);
                    }
                    message.success(t("已复制"));
                  } catch (err) {
                    console.log(err);
                    message.error(t("复制失败"));
                  }
                }}
                style={{ color: "#555" }}
              >
                <CopyOutlined />
              </a>
            </Tooltip>
          </div>
        ),
      },
      {
        title: headerTitle(t("操作")),
        valueType: "option1",
        key: "operation",
        hideInTable: !(canEdit || canDelete || showAssetActions || showBackupAction),
        width: showBackupAction ? 240 : 150,
        render: (_text: any, record: MiningPoolTableRow) => {
          const isBound = Boolean(record.asset_site_bound);
          const isMainPool = record.pool_category === "主矿池";

          return (
            <div className="flex items-center gap-2">
              {canEdit && (
                <Tooltip title={t("编辑")}>
                  <Button
                    type="text"
                    size="small"
                    aria-label={t("编辑")}
                    icon={<FormOutlined />}
                    onClick={() => showModal(record)}
                  />
                </Tooltip>
              )}
              {canDelete && isMainPool && (
                <Tooltip title={t("删除")}>
                  <Button
                    type="text"
                    size="small"
                    danger
                    aria-label={t("删除")}
                    icon={<DeleteOutlined />}
                    onClick={() =>
                      Modal.confirm({
                        title: t("确认删除此记录吗？"),
                        okText: t("提交审核"),
                        cancelText: t("取消"),
                        okButtonProps: { danger: true },
                        onOk: () => handleDelete(record.key),
                      })
                    }
                  />
                </Tooltip>
              )}
              {showBackupAction && record.pool_type === poolType && isMainPool && record.can_add_backup && (
                <Button
                  type="link"
                  size="small"
                  disabled={notices.get(record.pool_id)?.some((notice) => notice.addBackup)}
                  onClick={() => setBackupRow(record)}
                >
                  {t("添加备用矿池")}
                </Button>
              )}
              {showAssetActions && isMainPool && (
                <Dropdown
                  trigger={["click"]}
                  menu={{
                    items: [
                      {
                        key: "bind",
                        disabled: !canBindAssetSite,
                        label: (
                          <Tooltip title={isBound ? t("已绑定资产系统场地") : t("当前未绑定资产系统场地")}>
                            <span style={{ color: isBound ? "#16a34a" : "#d97706" }}>{t("资产绑定")}</span>
                          </Tooltip>
                        ),
                        icon: <LinkOutlined />,
                      },
                      {
                        key: "rebuild",
                        label: t("重建历史"),
                        icon: <RedoOutlined />,
                        disabled: !canRebuildHistory || assetPoolRecordRebuildMutation.isPending,
                      },
                    ],
                    onClick: ({ key }) => {
                      if (key === "bind") openAssetBindModal(record);
                      if (key === "rebuild" && isMainPool)
                        Modal.confirm({
                          title: t("确认重建该账户的资产变更历史？"),
                          content: t("将按当前资产数据重新生成该主矿池的资产变更历史。"),
                          okText: t("重建"),
                          cancelText: t("取消"),
                          onOk: () => handleRebuildAssetHistory(record),
                        });
                    },
                  }}
                >
                  <Button
                    type="text"
                    size="small"
                    aria-label={t("更多操作")}
                    icon={<EllipsisOutlined />}
                    loading={assetPoolRecordRebuildMutation.isPending && rebuildingPoolId === record.pool_id}
                  />
                </Dropdown>
              )}
            </div>
          );
        },
        // render: (record: { key: number }, action: { startEditable: (arg0: any) => void }) => [
        //   <a key={`edit-${record.key}`} onClick={() => showModal(record.key, record)}>
        //     {/* // <a key={`edit-${record.key}`} onClick={() => showModal(record.key)}> */}
        //     {/* 编辑 */}
        //     <FormOutlined />
        //   </a>,
        //   <Popconfirm
        //     title="确认删除此记录吗？"
        //     onConfirm={() => handleDelete(record.key)} // 调用 onDelete
        //     okText="是"
        //     cancelText="否"
        //   >
        //     <a key={`delete-${record.key}`}>
        //       {/* 删除 */}
        //       <DeleteOutlined style={{ color: "red" }} />
        //     </a>
        //   </Popconfirm>,
        // ],
      },
    ],
    [
      canEdit,
      canDelete,
      canBindAssetSite,
      canRebuildHistory,
      showBackupAction,
      poolType,
      notices,
      showAssetActions,
      assetPoolRecordRebuildMutation.isPending,
      handleDelete,
      handleRebuildAssetHistory,
      hashrateSortOrder,
      rebuildingPoolId,
      venueNameColumnWidth,
    ],
  );

  const accountColumns = useMemo(() => {
    if (!notices.size) return columns;
    return columns.map((column) => {
      const field = column.dataIndex;
      if (!field) return column;
      const render: ((value: any, row: MiningPoolTableRow) => React.ReactNode) | undefined = column.render;
      return {
        ...column,
        render(value: any, row: MiningPoolTableRow) {
          const current = render ? render(value, row) : value;
          const changes = row.pool_type === poolType && notices.get(row.pool_id);
          if (!changes) return current;
          return (
            <AccountReviewCell column={field} notices={changes} organization={poolType}>
              {current}
            </AccountReviewCell>
          );
        },
      };
    });
  }, [columns, notices, poolType]);

  // Loading 状态
  if (isLoadingPools) {
    return <Spin tip={t("加载中...")} />;
  }

  const handleNewMiningPool = async (values: MiningPool) => {
    const payload: MiningPool = {
      ...values,
      master_link: values.master_link.trim(),
      backup_link: values.backup_link?.trim() || undefined,
      owner_type: Number(values.owner_type ?? 2),
      is_overclocked: values.is_overclocked ?? 0,
      overclock_hashrate_per_machine:
        values.is_overclocked === 1 && values.overclock_hashrate_per_machine != null
          ? Number(values.overclock_hashrate_per_machine)
          : null,
    };
    const result = await newMutation.mutateAsync(payload);
    showReceipt(result.data.review_id);
  };

  const handleSave = async (rowKey: number, data: { [x: string]: any }): Promise<void> => {
    const miningPoolUpdate: MiningPoolUpdate = {
      id: rowKey as number, // 假设 rowKey 是 RecordID
      venue_id: data.venue_id,
      pool_name: data.pool_name,
      pool_type: poolType,
      country: data.country,
      owner_type: Number(data.owner_type ?? 2),
      status: data.status,
      pool_category: data.pool_category,
      is_overclocked: data.is_overclocked ?? 0,
      overclock_hashrate_per_machine:
        data.is_overclocked === 1 && data.overclock_hashrate_per_machine != null
          ? Number(data.overclock_hashrate_per_machine)
          : null,
      // energy_ratio: String(data.energy_ratio),
      // basic_hosting_fee: String(data.basic_hosting_fee),
      heat_diss_mode: Number(data.heat_diss_mode),
      link: data.link,
    };

    const result = await updateMutation.mutateAsync(miningPoolUpdate);
    showReceipt(result.data.review_id);
  };

  const handlePoolCategoryChange = (e: any) => {
    setPoolCategoryType(e.target.value);
    localStorage.setItem(`${StoragePrefix}_poolCategory`, e.target.value);
  };

  const onDownload = () => {
    // @ts-ignore
    exportMiningPoolListToExcel(filteredData);
  };

  // 搜索处理函数
  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  // 处理状态筛选变化
  const handleStatusFilterChange = (value: StatusFilterValue) => {
    // console.log("》〉》value", value);
    if (value === null || String(value).trim() === "" || value === undefined) {
      setStatusFilter(null);
      return;
    }
    setStatusFilter(value);
    // 重置分页到第一页（如果使用了分页组件的话）
    // 这里可以添加重置分页的逻辑
  };

  // Excel上传处理函数
  const handleExcelUpload = async (file: File) => {
    // try {
    const result = await uploadMiningPoolExcel(file);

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

  const showExcelUploadModal = () => {
    setExcelUploadModalVisible(true);
  };

  const hideExcelUploadModal = () => {
    setExcelUploadModalVisible(false);
  };

  // // 根据搜索词过滤数据
  // const filteredData = tableData
  //   .filter((item: { [s: string]: unknown } | ArrayLike<unknown>) => {
  //     return Object.values(item).some((value) =>
  //       String(value).toLowerCase().includes(searchTerm.toLowerCase()),
  //     );
  //   })
  //   .sort((a: any, b: any) => {
  //     const nameA = a.venue_name.toLowerCase(); // 转为小写进行比较
  //     const nameB = b.venue_name.toLowerCase();
  //     if (nameA < nameB) {
  //       return -1; // a 在 b 前
  //     }
  //     if (nameA > nameB) {
  //       return 1; // a 在 b 后
  //     }
  //     return 0; // 相等
  //   });

  // 根据搜索词过滤数据
  const filteredData = tableData
    .filter((item: { [key: string]: any }) => {
      // 审核入口只展示当前组织的目标行，自选和普通列表筛选仍保留给用户返回时使用。
      if (linkedPoolId !== null) {
        return (
          linkedOrganization === poolType &&
          item.pool_type === poolType &&
          item.pool_category === poolCategory &&
          String(item.pool_id) === linkedPoolId
        );
      }
      // 1️⃣ 搜索词过滤
      const search = (searchTerm || "").trim().toLowerCase();
      const matchesSearch =
        search === "" ||
        String(item?.venue_name || "")
          .toLowerCase()
          .includes(search) ||
        String(item?.pool_name || "")
          .toLowerCase()
          .includes(search);

      // 2️⃣ 收藏过滤
      const matchesCollection = !showCollectionOnly || item.collection === 1;

      // 3️⃣ 状态过滤
      const matchesStatus =
        statusFilter === null
          ? true
          : typeof statusFilter === "number"
            ? (String(item?.status ?? "").trim() === "" || item.status === statusFilter) &&
              (statusFilter !== 1 ||
                (item.account_lease_status !== LEASE_STATUS_PENDING_REMOVAL &&
                  item.account_lease_status !== LEASE_STATUS_PARTIAL &&
                  item.account_lease_status !== LEASE_STATUS_FULL))
            : statusFilter === ASSET_SWITCH_ENABLED_FILTER
              ? Number(item.asset_switch_enabled) === 1
              : item.account_lease_status === statusFilter;

      const matchesOperationMode =
        operationModeFilter === null || Number(item.operation_mode) === operationModeFilter;
      const matchesOwnerType = ownerTypeFilter === null || Number(item.owner_type) === ownerTypeFilter;

      return matchesSearch && matchesCollection && matchesStatus && matchesOperationMode && matchesOwnerType;
    })
    .sort((a: any, b: any) => {
      if (hashrateSortOrder) {
        const diff = Number(a.theoretical_hashrate) - Number(b.theoretical_hashrate);
        return hashrateSortOrder === "ascend" ? diff : -diff;
      }

      const nameA = a.venue_name.toLowerCase();
      const nameB = b.venue_name.toLowerCase();

      return nameA.localeCompare(nameB);
    });

  const selectedAssetSite = assetSiteList.find((item) => Number(item.id) === Number(selectedAssetSiteId));
  const isSelectedCurrentBoundAssetSite =
    Boolean(currentBoundAssetSite) && Number(currentBoundAssetSite?.id) === Number(selectedAssetSite?.id);

  // @ts-ignore
  return (
    <div>
      <div
        style={{ background: "#fff", color: "grey", borderRadius: "0.5rem", padding: "20px 0px" }}
        className="longdataTable [&_.ant-table-tbody>tr>td.ant-table-cell]:!py-2"
      >
        {linkedPoolId !== null ? (
          <div className="mx-3 mb-4 flex items-center gap-3">
            <span>
              {t("申请关联账户")} · {t(poolCategory)}
            </span>
            <Link to={ROUTE_PATHS.miningSetting} replace>
              {t("查看全部账户")}
            </Link>
          </div>
        ) : (
          <Row style={{ marginLeft: "8px", marginRight: "8px" }}>
            <Col span={24}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "nowrap",
                  gap: 12,
                  overflowX: "auto",
                  marginBottom: 16,
                  color: "#000",
                  padding: "0 2px",
                }}
              >
                <span style={{ flexShrink: 0 }}>
                  <Switch size="small" checked={showCollectionOnly} onChange={setShowCollectionOnly} />{" "}
                  {t("我的自选")}{" "}
                </span>
                <Radio.Group
                  size="small"
                  onChange={handlePoolCategoryChange}
                  value={poolCategory}
                  style={{ flexShrink: 0, fontSize: "13px" }}
                >
                  <Radio.Button value="主矿池" style={{ fontSize: "12px" }}>
                    {t("主矿池")}
                  </Radio.Button>
                  <Radio.Button value="备用矿池" style={{ fontSize: "12px" }}>
                    {t("备用矿池")}
                  </Radio.Button>
                </Radio.Group>

                <span style={{ display: "inline-flex", flexShrink: 0 }}>
                  {canCreate && (
                    <ActionButton
                      label={t("添加矿池")}
                      okText={t("提交审核")}
                      size="small"
                      // @ts-ignore
                      initialValues={emptyData}
                      onSubmit={handleNewMiningPool}
                      FormComponent={EditForm}
                      mode={ActionButtonMode.ADD}
                    />
                  )}
                </span>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    flexShrink: 0,
                    gap: 12,
                    marginLeft: "auto",
                  }}
                >
                  <Input
                    prefix={<SearchOutlined style={{ color: "rgba(0, 0, 0, 0.25)" }} size={18} />}
                    placeholder={t("筛选场地和子账户")}
                    value={searchTerm}
                    size="middle"
                    onChange={handleSearch}
                    style={{ flexShrink: 0, width: 220, fontSize: "12px" }}
                    className="text-sm"
                  />
                  <Select
                    size="middle"
                    className="small-select"
                    placeholder={t("筛选状态")}
                    allowClear
                    value={statusFilter}
                    onChange={handleStatusFilterChange}
                    dropdownClassName="small-select-dropdown"
                    style={{ flexShrink: 0, width: 120, fontSize: "12px", textAlign: "left" }}
                  >
                    <Option value={1} style={{ fontSize: "12px", textAlign: "left" }}>
                      <span className="status-dot status-active" />
                      <span>{t("活跃")}</span>
                    </Option>
                    <Option value={0} style={{ fontSize: "12px", textAlign: "left" }}>
                      <span className="status-dot status-removed" />
                      <span>{t("关机")}</span>
                    </Option>
                    <Option value={2} style={{ fontSize: "12px", textAlign: "left" }}>
                      <span className="status-dot status-offline " />
                      <span>{t("已撤场")}</span>
                    </Option>
                    <Option value={3} style={{ fontSize: "12px", textAlign: "left" }}>
                      <span className="status-dot status-active" />
                      <span>{t("入库")}</span>
                    </Option>
                    <Option
                      value={LEASE_STATUS_PENDING_REMOVAL}
                      style={{ fontSize: "12px", textAlign: "left" }}
                    >
                      <span style={{ color: LEASE_STATUS_COLOR_MAP[LEASE_STATUS_PENDING_REMOVAL] }}>
                        {t("待撤场")}
                      </span>
                    </Option>
                    <Option value={LEASE_STATUS_PARTIAL} style={{ fontSize: "12px", textAlign: "left" }}>
                      <span style={{ color: LEASE_STATUS_COLOR_MAP[LEASE_STATUS_PARTIAL] }}>
                        {t("部分租赁")}
                      </span>
                    </Option>
                    <Option value={LEASE_STATUS_FULL} style={{ fontSize: "12px", textAlign: "left" }}>
                      <span style={{ color: LEASE_STATUS_COLOR_MAP[LEASE_STATUS_FULL] }}>
                        {t("全部租赁")}
                      </span>
                    </Option>
                    <Option
                      value={ASSET_SWITCH_ENABLED_FILTER}
                      style={{ fontSize: "12px", textAlign: "left" }}
                    >
                      <span style={{ color: "#2563eb" }}>{t("资产接管已开启")}</span>
                    </Option>
                  </Select>
                  <Select
                    size="middle"
                    className="small-select"
                    placeholder={t("场地属性")}
                    allowClear
                    value={operationModeFilter}
                    onChange={(value) => setOperationModeFilter(value ?? null)}
                    dropdownClassName="small-select-dropdown"
                    style={{ flexShrink: 0, width: 120, fontSize: "12px", textAlign: "left" }}
                  >
                    <Option value={1}>{t("代管")}</Option>
                    <Option value={2}>{t("托管")}</Option>
                  </Select>
                  <Select
                    size="middle"
                    className="small-select"
                    placeholder={t("子账户属性")}
                    allowClear
                    value={ownerTypeFilter}
                    onChange={(value) => setOwnerTypeFilter(value ?? null)}
                    dropdownClassName="small-select-dropdown"
                    style={{ flexShrink: 0, width: 130, fontSize: "12px", textAlign: "left" }}
                  >
                    <Option value={0}>{t("自营")}</Option>
                    <Option value={1}>{t("客户")}</Option>
                    <Option value={2}>{t("合资")}</Option>
                  </Select>

                  <Button
                    type="primary"
                    size="small"
                    // ghost
                    icon={<ImportOutlined />}
                    style={{ flexShrink: 0 }}
                    hidden={!allows("hosting-record:manage")}
                    onClick={showExcelUploadModal}
                  >
                    {t("导入托管信息")}
                  </Button>

                  <Button
                    type="primary"
                    // icon={<DownloadOutlined />}
                    icon={<ExportOutlined />}
                    // size="middle"
                    // ghost
                    size="small"
                    className={"exportButton"}
                    style={{ flexShrink: 0, color: "#fff" }}
                    onClick={onDownload}
                  >
                    {t("导出")}
                  </Button>
                </div>
              </div>
            </Col>
          </Row>
        )}

        {showMyChanges && pending.isError && (
          <Alert
            type="warning"
            showIcon
            message="本人待审核变更加载失败"
            action={
              <Button type="link" size="small" onClick={() => void pending.refetch()}>
                重试
              </Button>
            }
          />
        )}
        {linkedPoolId !== null && linkedOrganization !== poolType ? (
          <Alert type="info" showIcon message={t("请切换到申请所属组织后查看账户")} />
        ) : linkedPoolId !== null && poolsFailed ? (
          <Alert type="error" showIcon message={t("账户列表加载失败")} />
        ) : linkedPoolId !== null &&
          !poolsData?.data?.some((pool: { id: number }) => String(pool.id) === linkedPoolId) ? (
          <Alert type="info" showIcon message={t("当前账户列表中找不到此账户")} />
        ) : (
          <EditTable
            tableData={filteredData}
            setTableData={setTableData}
            columns={accountColumns}
            components={{ header: { cell: ResizableHeaderCell } }}
            handleDelete={handleDelete}
            handleSave={handleSave}
          />
        )}
        <Modal
          title={t("绑定资产系统场地")}
          open={isAssetBindModalOpen}
          onOk={handleAssetSiteBind}
          onCancel={closeAssetBindModal}
          okText={t("确认绑定")}
          cancelText={t("取消")}
          confirmLoading={assetSiteMappingMutation.isPending}
          destroyOnClose
        >
          <div className="flex flex-col gap-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <div className="mb-2 text-sm font-medium text-slate-900">{t("当前账户")}</div>
              <div>{t("场地：{{value}}", { value: assetBindingRow?.venue_name || "-" })}</div>
              <div>{t("子账户：{{value}}", { value: assetBindingRow?.pool_name || "-" })}</div>
              <div>{t("系统场地 ID：{{value}}", { value: assetBindingRow?.venue_id ?? "-" })}</div>
              <div>{t("系统主矿池 ID：{{value}}", { value: assetBindingRow?.pool_id ?? "-" })}</div>
            </div>

            <div>
              <div className="mb-2 text-sm font-medium text-slate-900">{t("选择资产系统场地")}</div>
              <Select
                showSearch
                className="w-full"
                placeholder={t("请选择资产系统场地")}
                value={selectedAssetSiteId}
                loading={isLoadingAssetSiteInfo}
                optionFilterProp="label"
                onChange={(value) => setSelectedAssetSiteId(value)}
                options={assetSiteList.map((item) => ({
                  value: item.id,
                  label: `${item.name}（ID: ${item.id}）`,
                }))}
                notFoundContent={isLoadingAssetSiteInfo ? t("加载中...") : t("暂无资产场地")}
              />
            </div>

            <div className="rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700">
              <div className="mb-2 text-sm font-medium text-slate-900">{t("当前绑定情况")}</div>
              {currentBoundAssetSite ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span>{t("当前已绑定资产场地：")}</span>
                    <Tag color="green">{currentBoundAssetSite.name}</Tag>
                  </div>
                  <div>{t("资产场地 ID：{{id}}", { id: currentBoundAssetSite.id })}</div>
                  <div>{t("组织 ID：{{value}}", { value: currentBoundAssetSite.group_id || "-" })}</div>
                  <div className="flex items-center gap-2">
                    <span>{t("状态：")}</span>
                    <Tag color={currentBoundAssetSite.status === "active" ? "green" : "default"}>
                      {currentBoundAssetSite.status || "-"}
                    </Tag>
                  </div>
                  <div className="flex items-center gap-2">
                    <span>{t("资产接管：")}</span>
                    <Tag
                      color={
                        Number(currentBoundAssetSite.asset_switch_enabled ?? 0) === 1 ? "blue" : "default"
                      }
                    >
                      {Number(currentBoundAssetSite.asset_switch_enabled ?? 0) === 1
                        ? t("已开启")
                        : t("未开启")}
                    </Tag>
                  </div>
                  <div>
                    {t("切换时间：{{value}}", { value: currentBoundAssetSite.asset_switch_at || "-" })}
                  </div>
                </div>
              ) : assetBindingRow?.asset_site_bound && isLoadingAssetSiteInfo ? (
                <div>{t("当前已绑定资产系统场地，正在加载绑定详情...")}</div>
              ) : (
                <div>{t("当前未绑定资产系统场地")}</div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700">
              <div className="mb-3 text-sm font-medium text-slate-900">{t("资产接管配置")}</div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <div className="mb-2 text-xs text-slate-500">{t("是否启用资产接管")}</div>
                  <Switch
                    checked={Number(assetSwitchEnabled ?? 0) === 1}
                    checkedChildren={t("开启")}
                    unCheckedChildren={t("关闭")}
                    onChange={(checked) => setAssetSwitchEnabled(checked ? 1 : 0)}
                  />
                </div>
                <div>
                  <div className="mb-2 text-xs text-slate-500">{t("查询切换时间")}</div>
                  <DatePicker
                    showTime
                    allowClear
                    className="w-full"
                    value={assetSwitchAt ?? null}
                    onChange={(value) => setAssetSwitchAt(value)}
                    placeholder={t("未设置则为空")}
                  />
                </div>
              </div>
              <div className="mt-3 text-xs text-slate-400">
                {t("未设置切换时间时，新表仍会继续同步；切换配置只影响查询读取口径。")}
              </div>
            </div>

            {selectedAssetSite ? (
              <div
                className={`rounded-lg px-4 py-3 text-sm ${
                  isSelectedCurrentBoundAssetSite
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border border-blue-200 bg-blue-50 text-slate-700"
                }`}
              >
                <div
                  className={`mb-2 flex items-center gap-2 text-sm font-medium ${
                    isSelectedCurrentBoundAssetSite ? "text-emerald-900" : "text-slate-900"
                  }`}
                >
                  <span>{isSelectedCurrentBoundAssetSite ? t("当前绑定资产场地") : t("待绑定资产场地")}</span>
                  <Tag color={isSelectedCurrentBoundAssetSite ? "green" : "blue"}>
                    {isSelectedCurrentBoundAssetSite ? t("已绑定") : t("待切换")}
                  </Tag>
                </div>
                <div>{t("名称：{{name}}", { name: selectedAssetSite.name })}</div>
                <div>{t("资产场地 ID：{{id}}", { id: selectedAssetSite.id })}</div>
                <div>{t("组织 ID：{{value}}", { value: selectedAssetSite.group_id || "-" })}</div>
                <div className="flex items-center gap-2">
                  <span>{t("状态：")}</span>
                  <Tag color={selectedAssetSite.status === "active" ? "green" : "default"}>
                    {selectedAssetSite.status || "-"}
                  </Tag>
                </div>
                <div className="flex items-center gap-2">
                  <span>{t("资产接管：")}</span>
                  <Tag color={Number(assetSwitchEnabled ?? 0) === 1 ? "blue" : "default"}>
                    {Number(assetSwitchEnabled ?? 0) === 1 ? t("已开启") : t("未开启")}
                  </Tag>
                </div>
                <div>
                  {t("切换时间：{{value}}", {
                    value: assetSwitchAt ? dayjs(assetSwitchAt).format("YYYY-MM-DD HH:mm:ss") : "-",
                  })}
                </div>
                <div>{t("当前映射场地 ID：{{value}}", { value: selectedAssetSite.venue_id ?? 0 })}</div>
                <div>{t("当前映射主矿池 ID：{{value}}", { value: selectedAssetSite.pool_id ?? 0 })}</div>
              </div>
            ) : null}
          </div>
        </Modal>
        <Modal
          title={t("修改矿池")}
          className="editModal"
          closable={{ "aria-label": "Custom Close Button" }}
          open={isModalOpen}
          onOk={handleOk}
          okText={t("提交审核")}
          confirmLoading={updateMutation.isPending}
          onCancel={handleCancel}
        >
          <Form
            name="basic"
            form={form}
            labelCol={{ span: 8 }}
            labelWrap
            wrapperCol={{ span: 16 }}
            style={{ maxWidth: 600 }}
            initialValues={{ remember: true }}
            // onFinish={onFinish}
            // onFinishFailed={onFinishFailed}
            autoComplete="off"
          >
            {/* <Form.Item<FieldType>
            label="ID"
            name="id"
          >
            <Input />
          </Form.Item> */}
            <Form.Item<FieldType>
              label={t("子账户名称")}
              name="pool_name"
              rules={[{ required: true, message: "Please input your pool pool_name!" }]}
            >
              <Input />
            </Form.Item>

            <Form.Item<FieldType>
              label={t("场地")}
              name="venue_id" // 用于存储选中的场地 ID
              rules={[{ required: true, message: t("请选择场地!") }]} // 添加验证规则
            >
              <Select
                disabled
                placeholder={t("请选择场地")}
                allowClear
                style={{ width: "100%" }} // 设置宽度为100%
              >
                {venueList?.data?.map((venue: { id: number; venue_name: string }) => (
                  <Option key={venue.id} value={venue.id}>
                    {venue.venue_name}
                  </Option>
                ))}
              </Select>
            </Form.Item>

            {/* <Form.Item<FieldType>
            label="矿池类型"
            name="pool_type"
            rules={[{ required: true, message: "Please input your pool_type!" }]}
          >
            <Input />
          </Form.Item> */}

            <Form.Item<FieldType>
              label={t("场地类型")}
              name="pool_category"
              rules={[{ required: true, message: "Please input your pool_category!" }]}
            >
              <Select
                placeholder={t("请选择场地类型")}
                // onChange={onGenderChange}
                allowClear
                style={{ backgroundColor: "white" }}
              >
                <Option value="主矿池">{t("主矿池")}</Option>
                <Option value="备用矿池">{t("备用矿池")}</Option>
              </Select>
            </Form.Item>

            <Form.Item<FieldType>
              label={t("所属国家")}
              name="country"
              rules={[{ required: true, message: "Please input your country!" }]}
            >
              <Input />
            </Form.Item>
            <Form.Item<FieldType>
              label={t("账户归属")}
              name="owner_type"
              initialValue={2}
              rules={[{ required: true, message: t("请选择账户归属") }]}
            >
              <Select>
                <Option value={0}>{t("自营")}</Option>
                <Option value={1}>{t("客户")}</Option>
                <Option value={2}>{t("合资")}</Option>
              </Select>
            </Form.Item>

            <Form.Item<FieldType>
              label={t("状态")}
              name="status"
              rules={[{ required: true, message: "Please input your country!" }]}
            >
              <Radio.Group
                name="radiogroup"
                defaultValue={1}
                options={[
                  { value: 0, label: t("关机") },
                  { value: 1, label: t("活跃") },
                  { value: 2, label: t("已撤场") },
                  { value: 3, label: t("入库") },
                ]}
              />
            </Form.Item>

            <CoolingModeField />

            <Form.Item<FieldType>
              label={t("是否变频")}
              name="is_overclocked"
              rules={[{ required: true, message: t("请选择是否变频!") }]}
            >
              <Radio.Group
                options={[
                  { value: 0, label: t("否") },
                  { value: 1, label: t("是") },
                ]}
                onChange={(e) => {
                  if (e.target.value !== 1) {
                    form.setFieldValue("overclock_hashrate_per_machine", null);
                  }
                }}
              />
            </Form.Item>

            <Form.Item noStyle shouldUpdate={(prev, curr) => prev.is_overclocked !== curr.is_overclocked}>
              {({ getFieldValue }) =>
                getFieldValue("is_overclocked") === 1 ? (
                  <Form.Item<FieldType>
                    label={t("变频单机算力")}
                    name="overclock_hashrate_per_machine"
                    rules={[{ required: true, message: "Please input your variable-frequency hashrate!" }]}
                  >
                    <InputNumber style={{ width: 200 }} min={0} max={100000} step="0.01" />
                  </Form.Item>
                ) : null
              }
            </Form.Item>

            {/* <Form.Item<FieldType>
              label="能耗比"
              name="energy_ratio"
              rules={[{ required: true, message: "Please input your energy_ratio!" }]}
            >
             
              <InputNumber<string>
                style={{ width: 200 }}
                // defaultValue="1"
                min="0"
                max="100000"
                step="0.01"
                stringMode
              />
            </Form.Item>

            <Form.Item<FieldType>
              label="托管费"
              name="basic_hosting_fee"
              rules={[{ required: true, message: "Please input your basic_hosting_fee!" }]}
            >
            
              <InputNumber<string>
                style={{ width: 200 }}
                // defaultValue="1"
                min="0"
                max="100000"
                step="0.01"
                stringMode
              />
            </Form.Item> */}

            <Form.Item<FieldType>
              label="Link"
              name="link"
              rules={[{ required: true, message: "Please input your link!" }]}
            >
              <Input />
            </Form.Item>
          </Form>
        </Modal>

        {backupRow && backupRow.pool_type === poolType && canCreate && (
          <Modal
            title={t("添加备用矿池")}
            open
            okText={t("提交审核")}
            cancelText={t("取消")}
            confirmLoading={submittingBackup}
            onOk={() => backupForm.submit()}
            onCancel={() => {
              if (!submittingBackup) setBackupRow(null);
            }}
          >
            <Form
              form={backupForm}
              layout="vertical"
              preserve={false}
              onFinish={async ({ link }) => {
                if (submittingBackup) return;
                setSubmittingBackup(true);
                try {
                  const result = await submitBackupPool(backupRow.pool_id, link.trim());
                  showReceipt(result.data.review_id);
                  setBackupRow(null);
                } catch (err) {
                  backupForm.setFields([
                    { name: "link", errors: [err instanceof Error ? err.message : t("操作失败")] },
                  ]);
                } finally {
                  setSubmittingBackup(false);
                }
              }}
            >
              <Form.Item label={t("子账户")}>
                {backupRow.venue_name} · {backupRow.pool_name}
              </Form.Item>
              <Form.Item
                label={t("备用链接")}
                name="link"
                rules={[{ required: true, whitespace: true, message: t("请填写备用链接") }]}
              >
                <Input autoFocus />
              </Form.Item>
            </Form>
          </Modal>
        )}
        {/* Excel上传Modal */}
        <Modal
          title={t("Excel文件导入")}
          open={excelUploadModalVisible}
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
    </div>
  );
}
