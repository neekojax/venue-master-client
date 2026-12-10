import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  FilterOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import type { TableProps } from "antd";
import {
  Alert,
  Button,
  Empty,
  Form,
  Grid,
  Input,
  InputNumber,
  message,
  Modal,
  Pagination,
  Popconfirm,
  Popover,
  Space,
  Table,
  Tag,
  Tooltip,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { SiteTableName } from "../SiteTableName";
import {
  useCreateSiteAgentBinding,
  useDeleteSiteAgentBinding,
  useRefreshAllSiteDailyAnomalyStats,
  useRefreshSiteDailyAnomalyStats,
  useSiteAgentBindings,
  useSiteDailyAnomalyRefreshTask,
  useUpdateSiteAgentBinding,
} from "./hook";
import type {
  SiteAgentBindingFormValues,
  SiteAgentBindingPayload,
  SiteAgentBindingQueryParams,
  SiteAgentBindingRecord,
  SiteAgentBindingSearchValues,
  SiteDailyAnomalyRefreshSubmitData,
  SiteDailyAnomalyRefreshTask,
} from "./types";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import useAuthRedirect from "@/hooks/useAuthRedirect";
import { useSelector, useSettingsStore } from "@/stores";

import "@/components/edit-table/styles.css";
import "../management-list.css";

import { t } from "@/locales";

const DEFAULT_PAGE_SIZE = 20;
const ACTION_COLUMN_WIDTH = 252;

function pickValue<T>(...values: T[]): T | undefined {
  return values.find((value) => value !== undefined && value !== null);
}

function normalizeList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item ?? "").trim()).filter(Boolean);
  }

  if (typeof value === "string") {
    return value
      .split(/[\n,]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}

function listToText(value: unknown) {
  return normalizeList(value).join("\n");
}

function normalizeNumber(value: unknown) {
  if (value === "" || value === null || value === undefined) {
    return undefined;
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : undefined;
}

function normalizeRecord(item: any): SiteAgentBindingRecord {
  const agentName = String(pickValue(item?.agentName, item?.agent_name, "") || "");

  return {
    key: agentName,
    venueType: pickValue(item?.venueType, item?.venue_type),
    siteCode: String(pickValue(item?.siteCode, item?.site_code, "") || ""),
    siteName: String(pickValue(item?.siteName, item?.site_name, "") || ""),
    agentCode: pickValue(item?.agentCode, item?.agent_code),
    agentName,
    version: pickValue(item?.version),
    assetSiteId: normalizeNumber(pickValue(item?.assetSiteID, item?.assetSiteId, item?.asset_site_id)),
    minerCodeWhitelist: normalizeList(pickValue(item?.minerCodeWhitelist, item?.miner_code_whitelist)),
    minerCodeBlacklist: normalizeList(pickValue(item?.minerCodeBlacklist, item?.miner_code_blacklist)),
    machineTypeBlacklist: normalizeList(pickValue(item?.machineTypeBlacklist, item?.machine_type_blacklist)),
    ipRanges: normalizeList(pickValue(item?.ipRanges, item?.ip_ranges)),
    startMinute: normalizeNumber(pickValue(item?.startMinute, item?.start_minute)),
    agentIps: normalizeList(pickValue(item?.agentIps, item?.agent_ips)),
    createdAt: pickValue(item?.createdAt, item?.created_at),
    updatedAt: pickValue(item?.updatedAt, item?.updated_at),
  };
}

function buildPayload(
  values: SiteAgentBindingFormValues,
  existing: SiteAgentBindingRecord | null,
): SiteAgentBindingPayload {
  const startMinute = values.startMinute ?? null;
  const agentIps = normalizeList(values.agentIps);
  return {
    siteCode: values.siteCode.trim(),
    siteName: values.siteName.trim(),
    agentCode: values.agentCode?.trim() || undefined,
    agentName: values.agentName.trim(),
    version: existing?.version,
    assetSiteID: normalizeNumber(values.assetSiteId),
    minerCodeWhitelist: normalizeList(values.minerCodeWhitelist),
    minerCodeBlacklist: normalizeList(values.minerCodeBlacklist),
    machineTypeBlacklist: normalizeList(values.machineTypeBlacklist),
    ipRanges: normalizeList(values.ipRanges),
    startMinute: !existing || startMinute !== (existing.startMinute ?? null) ? startMinute : undefined,
    agentIps: !existing || agentIps.join("\n") !== existing.agentIps.join("\n") ? agentIps : undefined,
  };
}

function formatDateTime(value?: string) {
  if (!value) return "-";
  return value.replace("T", " ").replace("Z", "");
}

function renderBindingTags(items: string[], label: string, tagClassName = "") {
  if (!items.length) return <span className="text-slate-400">-</span>;

  return (
    <div className="flex min-w-0 items-center gap-1">
      <Tag className={`!m-0 min-w-0 truncate ${tagClassName}`} title={items[0]}>
        {items[0]}
      </Tag>
      {items.length > 1 && (
        <Popover
          trigger="click"
          title={label}
          content={
            <ul className="m-0 max-h-64 max-w-72 list-none overflow-auto p-0 text-xs leading-6">
              {items.map((item, index) => (
                <li key={index} className="break-all">
                  {item}
                </li>
              ))}
            </ul>
          }
        >
          <Button
            type="text"
            size="small"
            className="shrink-0 !px-1 !text-xs"
            aria-label={`${t("查看全部")} · ${label} (${items.length})`}
          >
            +{items.length - 1}
          </Button>
        </Popover>
      )}
    </div>
  );
}

function renderBindingName(name: string, code: string | undefined, codeLabel: string) {
  if (!name && !code) return "-";
  return (
    <Tooltip
      trigger={["hover", "focus"]}
      title={
        <div className="break-words">
          {name}
          {code && code !== name && (
            <div>
              {codeLabel}：{code}
            </div>
          )}
        </div>
      }
    >
      <span tabIndex={0} className="block truncate font-medium">
        {name || "-"}
      </span>
    </Tooltip>
  );
}

function getRefreshTaskAlertType(
  task?: SiteDailyAnomalyRefreshTask,
): "info" | "success" | "error" | "warning" {
  if (!task) return "info";
  if (task.status === "success") return "success";
  if (task.status === "failed") return "error";
  if (task.status === "running") return "warning";
  return "info";
}

function getRefreshTaskStatusText(task?: SiteDailyAnomalyRefreshTask) {
  if (!task) return "";
  if (task.status === "pending") return t("排队中");
  if (task.status === "running") return t("执行中");
  if (task.status === "success") return t("执行成功");
  if (task.status === "failed") return t("执行失败");
  return task.status;
}

export default function MiningAgentSettingPage() {
  useAuthRedirect();
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const canConfigure = useOrganizationPermissions().allows("miner-agent-monitor:manage");
  const { lg: pinSiteColumns } = Grid.useBreakpoint();

  const [searchForm] = Form.useForm<SiteAgentBindingSearchValues>();
  const [modalForm] = Form.useForm<SiteAgentBindingFormValues>();
  const [query, setQuery] = useState<SiteAgentBindingQueryParams>({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SiteAgentBindingRecord | null>(null);
  const [filterExpanded, setFilterExpanded] = useState(true);
  const [refreshTaskId, setRefreshTaskId] = useState<string | null>(null);
  const [refreshTaskSnapshot, setRefreshTaskSnapshot] = useState<SiteDailyAnomalyRefreshTask | null>(null);
  const [submittingRefreshSiteCode, setSubmittingRefreshSiteCode] = useState<string | null>(null);
  const [submittingRefreshAll, setSubmittingRefreshAll] = useState(false);
  const [ipRangesPreview, setIpRangesPreview] = useState<{
    agentName: string;
    items: string[];
  } | null>(null);
  const notifyTaskStatusRef = useRef<string>("");

  const listQuery = useSiteAgentBindings(poolType, query);
  const createMutation = useCreateSiteAgentBinding(poolType);
  const updateMutation = useUpdateSiteAgentBinding(poolType);
  const deleteMutation = useDeleteSiteAgentBinding(poolType);
  const refreshSiteMutation = useRefreshSiteDailyAnomalyStats(poolType);
  const refreshAllMutation = useRefreshAllSiteDailyAnomalyStats(poolType);
  const refreshTaskQuery = useSiteDailyAnomalyRefreshTask(poolType, refreshTaskId);

  const listData = useMemo(() => {
    const payload = listQuery.data?.data;
    const rows = Array.isArray(payload?.list) ? payload.list.map(normalizeRecord) : [];

    return {
      total: Number(payload?.total ?? 0),
      page: Number(payload?.page ?? query.page ?? 1),
      pageSize: Number(payload?.pageSize ?? query.pageSize ?? DEFAULT_PAGE_SIZE),
      list: rows,
    };
  }, [listQuery.data, query.page, query.pageSize]);

  const currentRefreshTask = refreshTaskQuery.data?.data ?? refreshTaskSnapshot;
  const isRefreshTaskActive =
    currentRefreshTask?.status === "pending" || currentRefreshTask?.status === "running";
  const activeRefreshSiteCode =
    isRefreshTaskActive && currentRefreshTask?.scopeType === "site" ? currentRefreshTask.siteCode : null;
  const activeRefreshAllSite = isRefreshTaskActive && currentRefreshTask?.scopeType === "all_site";

  useEffect(() => {
    if (refreshTaskQuery.data?.data) {
      setRefreshTaskSnapshot(refreshTaskQuery.data.data);
    }
  }, [refreshTaskQuery.data]);

  useEffect(() => {
    if (!currentRefreshTask) return;
    if (currentRefreshTask.status === "success" || currentRefreshTask.status === "failed") {
      setSubmittingRefreshAll(false);
      setSubmittingRefreshSiteCode(null);
    }
  }, [currentRefreshTask]);

  useEffect(() => {
    if (!currentRefreshTask) return;

    const notifyKey = `${currentRefreshTask.taskId}:${currentRefreshTask.status}`;
    if (notifyTaskStatusRef.current === notifyKey) return;

    if (currentRefreshTask.status === "success") {
      notifyTaskStatusRef.current = notifyKey;
      message.success(
        t("{{value}}异常数刷新完成", {
          value:
            currentRefreshTask.scopeType === "all_site"
              ? t("全场")
              : currentRefreshTask.siteCode || t("场地"),
        }),
      );
      void listQuery.refetch();
      return;
    }

    if (currentRefreshTask.status === "failed") {
      notifyTaskStatusRef.current = notifyKey;
      message.error(currentRefreshTask.errorMessage || t("异常数刷新任务执行失败"));
    }
  }, [currentRefreshTask, listQuery]);

  const handleRefreshTaskSubmitResult = useCallback(
    (data: SiteDailyAnomalyRefreshSubmitData | undefined, successMessage: string) => {
      if (!data?.task?.taskId) {
        message.success(successMessage);
        return;
      }

      setRefreshTaskId(data.task.taskId);
      setRefreshTaskSnapshot(data.task);
      notifyTaskStatusRef.current = "";

      if (data.existingTask) {
        message.info(t("检测到已有同类任务在执行，已复用现有任务"));
      } else {
        message.success(successMessage);
      }
    },
    [],
  );

  const handleAdd = useCallback(() => {
    setEditingRecord(null);
    modalForm.resetFields();
    setIsModalOpen(true);
  }, [modalForm]);

  const handleEdit = useCallback(
    (record: SiteAgentBindingRecord) => {
      setEditingRecord(record);
      modalForm.setFieldsValue({
        siteCode: record.siteCode,
        siteName: record.siteName,
        agentCode: record.agentCode,
        agentName: record.agentName,
        assetSiteId: record.assetSiteId,
        minerCodeWhitelist: listToText(record.minerCodeWhitelist),
        minerCodeBlacklist: listToText(record.minerCodeBlacklist),
        machineTypeBlacklist: listToText(record.machineTypeBlacklist),
        ipRanges: listToText(record.ipRanges),
        startMinute: record.startMinute ?? null,
        agentIps: listToText(record.agentIps),
      });
      setIsModalOpen(true);
    },
    [modalForm],
  );

  const handleDelete = useCallback(
    async (record: SiteAgentBindingRecord) => {
      try {
        await deleteMutation.mutateAsync(record.agentName);
        message.success(t("删除成功"));
      } catch (error) {
        message.error((error as Error).message || t("删除失败"));
      }
    },
    [deleteMutation],
  );

  const handleRefreshAll = useCallback(async () => {
    if (isRefreshTaskActive) {
      message.warning(t("当前已有异常数刷新任务执行中，请等待完成后再提交"));
      return;
    }

    setSubmittingRefreshAll(true);
    try {
      const res = (await refreshAllMutation.mutateAsync()) as { data?: SiteDailyAnomalyRefreshSubmitData };
      handleRefreshTaskSubmitResult(res.data, t("全场异常数刷新任务已提交"));
    } catch (error) {
      setSubmittingRefreshAll(false);
      message.error((error as Error).message || t("提交全场异常数刷新任务失败"));
    }
  }, [handleRefreshTaskSubmitResult, isRefreshTaskActive, refreshAllMutation]);

  const handleRefreshSite = useCallback(
    async (record: SiteAgentBindingRecord) => {
      if (isRefreshTaskActive) {
        message.warning(t("当前已有异常数刷新任务执行中，请等待完成后再提交"));
        return;
      }

      setSubmittingRefreshSiteCode(record.siteCode);
      try {
        const res = (await refreshSiteMutation.mutateAsync(record.siteCode)) as {
          data?: SiteDailyAnomalyRefreshSubmitData;
        };
        handleRefreshTaskSubmitResult(
          res.data,
          t("场地 {{siteCode}} 异常数刷新任务已提交", { siteCode: record.siteCode }),
        );
      } catch (error) {
        setSubmittingRefreshSiteCode(null);
        message.error((error as Error).message || t("提交场地异常数刷新任务失败"));
      }
    },
    [handleRefreshTaskSubmitResult, isRefreshTaskActive, refreshSiteMutation],
  );

  const handleSearch = useCallback(
    (values: SiteAgentBindingSearchValues) => {
      setQuery({
        page: 1,
        pageSize: query.pageSize ?? DEFAULT_PAGE_SIZE,
        siteCode: values.siteCode?.trim() || undefined,
        siteName: values.siteName?.trim() || undefined,
        agentCode: values.agentCode?.trim() || undefined,
        agentName: values.agentName?.trim() || undefined,
      });
    },
    [query.pageSize],
  );

  const handleReset = useCallback(() => {
    searchForm.resetFields();
    setQuery({ page: 1, pageSize: query.pageSize ?? DEFAULT_PAGE_SIZE });
  }, [query.pageSize, searchForm]);

  const handleCopyIpRanges = useCallback(async (record: SiteAgentBindingRecord) => {
    if (!record.ipRanges.length) {
      message.info(t("当前没有可复制的 IP 范围"));
      return;
    }

    try {
      await navigator.clipboard.writeText(record.ipRanges.join("\n"));
      message.success(t("已复制 {{agentName}} 的 IP 范围", { agentName: record.agentName }));
    } catch (error) {
      message.error((error as Error).message || t("复制 IP 范围失败"));
    }
  }, []);

  const handleSubmit = useCallback(async () => {
    try {
      const values = await modalForm.validateFields();
      const payload = buildPayload(values, editingRecord);

      if (editingRecord) {
        await updateMutation.mutateAsync({ agentName: editingRecord.agentName, payload });
        message.success(t("更新成功"));
      } else {
        await createMutation.mutateAsync(payload);
        message.success(t("创建成功"));
      }

      setIsModalOpen(false);
      setEditingRecord(null);
      modalForm.resetFields();
    } catch (error) {
      if ((error as { errorFields?: unknown[] })?.errorFields) {
        return;
      }
      message.error((error as Error).message || t("保存失败"));
    }
  }, [createMutation, editingRecord, modalForm, updateMutation]);

  const columns = useMemo<ColumnsType<SiteAgentBindingRecord>>(
    () => [
      {
        title: t("序号"),
        key: "index",
        width: 60,
        align: "center",
        fixed: pinSiteColumns ? "left" : undefined,
        className: "mining-list-index",
        render: (_: unknown, __: SiteAgentBindingRecord, index: number) =>
          (listData.page - 1) * listData.pageSize + index + 1,
      },
      {
        title: t("场地名称"),
        dataIndex: "siteName",
        key: "siteName",
        width: 248,
        fixed: pinSiteColumns ? "left" : undefined,
        render: (value: string, record: SiteAgentBindingRecord) => (
          <SiteTableName name={value}>
            {renderBindingName(value, record.siteCode, t("场地编码"))}
          </SiteTableName>
        ),
      },
      {
        title: t("代理信息"),
        key: "agentInfo",
        width: 240,
        render: (_: unknown, record: SiteAgentBindingRecord) =>
          renderBindingName(record.agentName, record.agentCode, t("代理编码")),
      },
      {
        title: t("代理 IP"),
        dataIndex: "agentIps",
        key: "agentIps",
        width: 148,
        render: (value: string[]) => renderBindingTags(value, t("代理 IP")),
      },
      {
        title: t("矿工号白名单"),
        dataIndex: "minerCodeWhitelist",
        key: "minerCodeWhitelist",
        width: 165,
        render: (value: string[]) =>
          renderBindingTags(value, t("矿工号白名单"), "!border-emerald-200 !bg-emerald-50 !text-emerald-700"),
      },
      {
        title: t("矿机编号黑名单"),
        dataIndex: "minerCodeBlacklist",
        key: "minerCodeBlacklist",
        width: 155,
        render: (value: string[]) =>
          renderBindingTags(value, t("矿机编号黑名单"), "!border-rose-200 !bg-rose-50 !text-rose-700"),
      },
      {
        title: t("机型黑名单"),
        dataIndex: "machineTypeBlacklist",
        key: "machineTypeBlacklist",
        width: 140,
        render: (value: string[]) =>
          renderBindingTags(value, t("机型黑名单"), "!border-rose-200 !bg-rose-50 !text-rose-700"),
      },
      {
        title: t("IP 范围"),
        dataIndex: "ipRanges",
        key: "ipRanges",
        width: 130,
        render: (value: string[], record: SiteAgentBindingRecord) => {
          if (!value.length) {
            return <span className="text-gray-400">-</span>;
          }

          return (
            <Space size={2}>
              <Button
                type="link"
                size="small"
                className="!px-1"
                title={t("查看")}
                onClick={() => setIpRangesPreview({ agentName: record.agentName, items: value })}
              >
                {t("共 {{length}} 段", { length: value.length })}
              </Button>
              <Button
                type="text"
                size="small"
                icon={<CopyOutlined />}
                aria-label={t("复制")}
                title={t("复制")}
                onClick={() => void handleCopyIpRanges(record)}
              />
            </Space>
          );
        },
      },
      {
        title: t("启动分钟"),
        dataIndex: "startMinute",
        key: "startMinute",
        width: 85,
        render: (value: number | undefined) => value ?? "-",
      },
      {
        title: t("资产场地ID"),
        dataIndex: "assetSiteId",
        key: "assetSiteId",
        width: 100,
        render: (value: number | undefined) => value ?? "-",
      },
      {
        title: t("更新时间"),
        dataIndex: "updatedAt",
        key: "updatedAt",
        width: 200,
        render: (value?: string) => (
          <span className="tabular-nums text-slate-500">{formatDateTime(value)}</span>
        ),
      },
      {
        title: t("操作"),
        key: "action",
        fixed: "right",
        width: ACTION_COLUMN_WIDTH,
        hidden: !canConfigure,
        render: (_: unknown, record: SiteAgentBindingRecord) => {
          const siteRefreshLoading =
            (refreshSiteMutation.isPending && submittingRefreshSiteCode === record.siteCode) ||
            activeRefreshSiteCode === record.siteCode;
          const refreshDisabled = isRefreshTaskActive && activeRefreshSiteCode !== record.siteCode;

          return (
            <Space size={4}>
              <Button
                type="link"
                size="small"
                className="!px-1"
                icon={<EditOutlined />}
                onClick={() => handleEdit(record)}
              >
                {t("编辑")}
              </Button>
              <Button
                size="small"
                icon={<ReloadOutlined />}
                aria-label={t("刷新异常数")}
                onClick={() => void handleRefreshSite(record)}
                loading={siteRefreshLoading}
                disabled={refreshDisabled}
              >
                {t("刷新异常数")}
              </Button>
              <Popconfirm
                title={t("确认删除该代理设置？")}
                okText={t("删除")}
                cancelText={t("取消")}
                onConfirm={() => handleDelete(record)}
              >
                <Button
                  danger
                  size="small"
                  icon={<DeleteOutlined />}
                  type="text"
                  aria-label={t("删除")}
                  title={t("删除")}
                  loading={deleteMutation.isPending}
                />
              </Popconfirm>
            </Space>
          );
        },
      },
    ],
    [
      canConfigure,
      pinSiteColumns,
      activeRefreshSiteCode,
      deleteMutation.isPending,
      handleDelete,
      handleCopyIpRanges,
      handleEdit,
      handleRefreshSite,
      isRefreshTaskActive,
      listData.page,
      listData.pageSize,
      refreshSiteMutation.isPending,
      submittingRefreshSiteCode,
    ],
  );

  const submitting = createMutation.isPending || updateMutation.isPending;

  const tableLocale: TableProps<SiteAgentBindingRecord>["locale"] = {
    emptyText: (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          query.siteCode || query.siteName || query.agentCode || query.agentName
            ? t("暂无匹配数据")
            : t("暂无代理绑定数据")
        }
      />
    ),
  };

  const refreshAllButtonText = activeRefreshAllSite
    ? t("全场异常数{{value}}", { value: getRefreshTaskStatusText(currentRefreshTask) })
    : isRefreshTaskActive
      ? t("已有场地任务执行中")
      : t("刷新全场异常数");

  return (
    <div className="mining-management-list longdataTable">
      <div className="mining-list-toolbar flex flex-wrap items-end gap-x-5 gap-y-3">
        <div id="agent-binding-filters" hidden={!filterExpanded} className="mining-agent-filters">
          <Form
            form={searchForm}
            name="agent-binding-search"
            layout="vertical"
            colon={false}
            size="middle"
            onFinish={handleSearch}
            aria-label={t("以下筛选项均支持模糊搜索")}
            className="mining-filter-form mining-agent-form"
          >
            {(
              [
                ["siteName", t("场地名称")],
                ["siteCode", t("场地编码")],
                ["agentName", t("代理名称")],
                ["agentCode", t("代理编码")],
              ] as const
            ).map(([name, label]) => (
              <Form.Item key={name} name={name} label={label}>
                <Input allowClear />
              </Form.Item>
            ))}
            <div className="mining-query-actions">
              <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
                {t("搜索")}
              </Button>
              <Button onClick={handleReset}>{t("重置")}</Button>
            </div>
          </Form>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            type="text"
            size="middle"
            icon={<FilterOutlined />}
            title={filterExpanded ? t("收起筛选") : t("展开筛选")}
            aria-label={filterExpanded ? t("收起筛选") : t("展开筛选")}
            aria-controls="agent-binding-filters"
            aria-expanded={filterExpanded}
            onClick={() => setFilterExpanded((v) => !v)}
          />
          <Button
            type="text"
            size="middle"
            icon={<ReloadOutlined />}
            title={t("刷新")}
            aria-label={t("刷新")}
            onClick={() => void listQuery.refetch()}
            loading={listQuery.isFetching}
          />
          {canConfigure && (
            <>
              <Button
                size="middle"
                onClick={() => void handleRefreshAll()}
                loading={(refreshAllMutation.isPending && submittingRefreshAll) || activeRefreshAllSite}
                disabled={isRefreshTaskActive && !activeRefreshAllSite}
              >
                {refreshAllButtonText}
              </Button>
              <Button size="middle" type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
                {t("新增代理设置")}
              </Button>
            </>
          )}
        </div>
      </div>
      {currentRefreshTask ? (
        <div className="px-4 pt-4">
          <Alert
            type={getRefreshTaskAlertType(currentRefreshTask)}
            showIcon
            closable
            onClose={() => {
              setRefreshTaskId(null);
              setRefreshTaskSnapshot(null);
              notifyTaskStatusRef.current = "";
            }}
            message={t("{{value}}异常数刷新{{value2}}", {
              value:
                currentRefreshTask.scopeType === "all_site"
                  ? t("全场")
                  : currentRefreshTask.siteCode || t("场地"),
              value2: getRefreshTaskStatusText(currentRefreshTask),
            })}
            description={
              <div className="text-xs leading-6">
                <div>
                  {t("任务 ID：")}
                  <span className="font-mono">{currentRefreshTask.taskId}</span>
                </div>
                <div>
                  {t("时间窗口：{{dateFrom}} 至 {{dateTo}}，共{{value}} {{windowDays}} 天", {
                    dateFrom: currentRefreshTask.dateFrom,
                    dateTo: currentRefreshTask.dateTo,
                    value: " ",
                    windowDays: currentRefreshTask.windowDays,
                  })}
                </div>
                <div>
                  {t("场地数：{{siteCount}}，删除：{{deletedRows}}，写入： {{upsertedRows}}", {
                    siteCount: currentRefreshTask.siteCount,
                    deletedRows: currentRefreshTask.deletedRows,
                    upsertedRows: currentRefreshTask.upsertedRows,
                  })}
                </div>
                <div>
                  {t("创建时间：{{value}}，更新时间： {{value2}}", {
                    value: formatDateTime(currentRefreshTask.createdAt),
                    value2: formatDateTime(currentRefreshTask.updatedAt),
                  })}
                </div>
                {currentRefreshTask.startedAt ? (
                  <div>
                    {t("开始时间：{{value}} {{value2}}", {
                      value: formatDateTime(currentRefreshTask.startedAt),
                      value2: currentRefreshTask.finishedAt
                        ? t("，完成时间：{{value}}", {
                            value: formatDateTime(currentRefreshTask.finishedAt),
                          })
                        : "",
                    })}
                  </div>
                ) : null}
                {currentRefreshTask.errorMessage ? (
                  <div className="text-red-500">
                    {t("错误信息：{{errorMessage}}", { errorMessage: currentRefreshTask.errorMessage })}
                  </div>
                ) : null}
              </div>
            }
          />
        </div>
      ) : null}

      {listQuery.isError && (
        <Alert
          className="mx-2 mt-4"
          type="error"
          showIcon
          message={(listQuery.error as Error)?.message || t("矿机代理设置列表加载失败")}
        />
      )}
      <Table<SiteAgentBindingRecord>
        rowKey="key"
        columns={columns}
        dataSource={listData.list}
        loading={listQuery.isLoading || listQuery.isFetching}
        size="middle"
        className="mining-list-table custom-table edit-sets"
        tableLayout="fixed"
        scroll={{ x: 1671 + (canConfigure ? ACTION_COLUMN_WIDTH : 0) }}
        locale={tableLocale}
        pagination={false}
      />
      <div className="mining-list-pagination">
        <Pagination
          current={listData.page}
          pageSize={listData.pageSize}
          total={listData.total}
          showSizeChanger
          pageSizeOptions={[10, 20, 50, 100, 200]}
          showTotal={(total) => t("共 {{total}} 条记录", { total })}
          onChange={(page, pageSize) => setQuery((prev) => ({ ...prev, page, pageSize }))}
        />
      </div>

      <Modal
        title={editingRecord ? t("编辑代理设置") : t("新增代理设置")}
        open={isModalOpen}
        onOk={() => void handleSubmit()}
        onCancel={() => {
          setIsModalOpen(false);
          setEditingRecord(null);
        }}
        confirmLoading={submitting}
        destroyOnHidden
        width={760}
        styles={{ body: { maxHeight: "65vh", overflowY: "auto" } }}
      >
        <Form
          form={modalForm}
          name="agent-binding-editor"
          layout="vertical"
          size="middle"
          className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 [&_.ant-form-item]:!mb-0 [&_.ant-form-item-label]:!pb-1 [&_.ant-form-item-label>label]:!text-xs"
        >
          <Form.Item
            name="siteCode"
            label={t("场地编码")}
            rules={[{ required: true, message: t("请输入场地编码") }]}
          >
            <Input placeholder={t("请输入场地编码")} />
          </Form.Item>
          <Form.Item
            name="siteName"
            label={t("场地名称")}
            rules={[{ required: true, message: t("请输入场地名称") }]}
          >
            <Input placeholder={t("请输入场地名称")} />
          </Form.Item>
          <Form.Item name="agentCode" label={t("代理编码")}>
            <Input placeholder={t("请输入代理编码")} />
          </Form.Item>
          <Form.Item
            name="agentName"
            label={t("代理名称")}
            rules={[{ required: true, message: t("请输入代理名称") }]}
          >
            <Input placeholder={t("请输入代理名称")} />
          </Form.Item>

          <Form.Item
            name="startMinute"
            label={t("启动分钟")}
            rules={[{ type: "integer", min: 0, max: 59, message: t("启动分钟必须是 0 到 59 的整数") }]}
          >
            <InputNumber className="!w-full" min={0} max={59} placeholder={t("留空表示未配置，0 表示整点")} />
          </Form.Item>

          <Form.Item name="assetSiteId" label={t("资产场地ID")}>
            <InputNumber className="!w-full" min={0} precision={0} placeholder={t("请输入资产场地ID")} />
          </Form.Item>
          <Form.Item name="agentIps" label={t("代理 IP")}>
            <Input.TextArea rows={3} placeholder={t("每行或逗号分隔一个 IPv4 或 IPv6 地址")} />
          </Form.Item>

          <Form.Item name="minerCodeBlacklist" label={t("矿机编号黑名单")}>
            <Input.TextArea rows={3} placeholder={t("每行或逗号分隔一个矿机编号")} />
          </Form.Item>

          <Form.Item name="minerCodeWhitelist" label={t("矿工号白名单")}>
            <Input.TextArea rows={3} placeholder={t("每行或逗号分隔一个矿工号")} />
          </Form.Item>

          <Form.Item name="machineTypeBlacklist" label={t("机型黑名单")}>
            <Input.TextArea rows={3} placeholder={t("每行或逗号分隔一个机型")} />
          </Form.Item>

          <Form.Item name="ipRanges" label={t("IP 范围")} className="sm:col-span-2">
            <Input.TextArea rows={3} placeholder={t("每行或逗号分隔一个 IP 范围")} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          ipRangesPreview
            ? t("{{agentName}} 的 IP 范围", { agentName: ipRangesPreview.agentName })
            : t("IP 范围")
        }
        open={Boolean(ipRangesPreview)}
        footer={[
          <Button
            key="copy"
            icon={<CopyOutlined />}
            onClick={() => {
              if (!ipRangesPreview) return;
              void navigator.clipboard
                .writeText(ipRangesPreview.items.join("\n"))
                .then(() => {
                  message.success(t("IP 范围已复制"));
                })
                .catch((error: Error) => {
                  message.error(error.message || t("复制 IP 范围失败"));
                });
            }}
          >
            {t("复制")}
          </Button>,
          <Button key="close" type="primary" onClick={() => setIpRangesPreview(null)}>
            {t("关闭")}
          </Button>,
        ]}
        onCancel={() => setIpRangesPreview(null)}
        destroyOnHidden
        width={720}
      >
        {ipRangesPreview?.items.length ? (
          <div className="max-h-[420px] overflow-auto flex flex-wrap gap-2">
            {ipRangesPreview.items.map((item) => (
              <Tag key={item} className="!mr-0">
                {item}
              </Tag>
            ))}
          </div>
        ) : (
          <span className="text-gray-400">-</span>
        )}
      </Modal>
    </div>
  );
}
