import { useEffect, useMemo, useState } from "react";
import {
  CheckOutlined,
  DownloadOutlined,
  DownOutlined,
  FilterOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  ReloadOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, DatePicker, Empty, Input, message, Popover, Select, Table, Tag, Typography } from "antd";
import type { ColumnsType, SorterResult, SortOrder } from "antd/es/table/interface";
import dayjs from "dayjs";
import MonitorSiteState from "@/components/monitor-site-state";
import { monitorSiteState } from "@/components/monitor-site-state/state";
import {
  type AbnormalAnalysisDetailItem,
  type AbnormalAnalysisDetailMinerCodeGroup,
  type AbnormalAnalysisDetailParams,
  type AbnormalAnalysisDetailResponse,
  type AllSiteAnomalyStatsResponse,
  fetchAbnormalAnalysisDetail,
  fetchAbnormalAnalysisDetailExport,
  fetchAllSiteAnomalyStats,
  fetchSiteAnomalySiteList,
  fetchSiteAnomalyStats,
  type SiteAnomalySiteListItem,
  type SiteAnomalySiteListResponse,
  type SiteAnomalyStatsResponse,
} from "./api";
import { hasAnomalyHistory } from "./observations";
import { Overview, RetryNotice } from "./Overview";
import useAuthRedirect from "@/hooks/useAuthRedirect";
import { useSelector, useSettingsStore } from "@/stores";

import "./index.css";

import { t } from "@/locales";
import ResizableHeaderCell from "@/pages/custody-statistics/statistics/components/ResizableHeaderCell";
import { renderCopyableCell, renderMacCell, renderWorkerTag } from "@/pages/farm-monitor/tableCells";
import { downloadExcelBlobResponse, formatSnapshotText } from "@/pages/farm-monitor/utils";

type DetailFilters = Pick<
  AbnormalAnalysisDetailParams,
  "mac" | "controlBoardSN" | "hashBoardSN" | "minerId" | "refreshTimeFrom" | "isDismantled" | "assetOwnership"
>;
type DetailOrderBy = "refreshTimeDesc" | "refreshTimeAsc";

const refreshTimeSortDirections: SortOrder[] = ["descend", "ascend", "descend"];

const detailTagStyles = {
  在架: { color: "success" },
  下架: { color: "error" },
  自有: { color: "processing" },
  非自有: { className: "anomaly-tag-non-owned" },
  未知: { className: "anomaly-tag-unknown" },
};

function renderDetailTag(value: AbnormalAnalysisDetailItem["isDismantled" | "assetOwnership"]) {
  const label = value || "未知";
  return <Tag {...detailTagStyles[label]}>{t(label)}</Tag>;
}

function safeStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0 && item !== "null" && item !== "undefined" && item !== "-")
    : [];
}

function renderBoardSerials(values: string[], search?: string) {
  const serials = safeStringArray(values);
  if (serials.length < 2) return renderCopyableCell(serials[0]);

  const query = search?.toLowerCase();
  const preview = (query && serials.find((sn) => sn.toLowerCase().includes(query))) || serials[0];
  const label = t("算力板序列号");
  return (
    <div className="flex min-w-0 items-center gap-1">
      <span className="min-w-0 truncate" title={preview}>
        {preview}
      </span>
      <Popover
        trigger="click"
        placement="bottomLeft"
        getPopupContainer={() => (document.fullscreenElement as HTMLElement | null) ?? document.body}
        title={label}
        content={
          <ul className="m-0 max-h-64 max-w-72 list-none overflow-auto p-0">
            {serials.map((sn, index) => (
              <li key={index} className="flex items-baseline justify-between gap-3 py-1">
                <span className="min-w-0 break-all text-[13px]">{sn}</span>
                <Typography.Text
                  className="shrink-0"
                  copyable={{ text: sn, tooltips: [t("复制"), t("已复制")] }}
                />
              </li>
            ))}
          </ul>
        }
      >
        <Button
          size="small"
          type="link"
          className="shrink-0 !h-5 !px-1 !text-xs"
          aria-label={`${t("查看全部")} · ${label} (${serials.length})`}
        >
          +{serials.length - 1}
        </Button>
      </Popover>
      <Typography.Text
        className="snapshot-copy-action"
        copyable={{ text: serials.join(", "), tooltips: [t("复制全部"), t("已复制")] }}
      />
    </div>
  );
}

function safeMinerCodeGroups(value: unknown): AbnormalAnalysisDetailMinerCodeGroup[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const siteValue = pickValue(
        (item as { site?: unknown }).site,
        (item as { siteName?: unknown }).siteName,
      );
      const site = typeof siteValue === "string" ? siteValue.trim() : "";
      const minerCode = safeStringArray((item as { minerCode?: unknown }).minerCode);
      if (!site) return null;
      return { site, minerCode };
    })
    .filter((item): item is AbnormalAnalysisDetailMinerCodeGroup => Boolean(item));
}

function pickValue<T>(...values: T[]): T | undefined {
  return values.find((value) => value !== undefined && value !== null);
}

export default function AbnormalAnalysisPage() {
  useAuthRedirect();
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  return <AnalysisWorkspace key={poolType} poolType={poolType} />;
}

function AnalysisWorkspace({ poolType }: { poolType: string }) {
  const [site, setSite] = useState<SiteAnomalySiteListItem | null>(null);
  const [draft, setDraft] = useState<DetailFilters>({});
  const [filters, setFilters] = useState<DetailFilters>({});
  const [detailExporting, setDetailExporting] = useState(false);
  const [detailPage, setDetailPage] = useState(1);
  const [detailPageSize, setDetailPageSize] = useState(20);
  const [detailOrderBy, setDetailOrderBy] = useState<DetailOrderBy>("refreshTimeDesc");
  const [minerOpen, setMinerOpen] = useState(false);
  const [detailFilterExpanded, setDetailFilterExpanded] = useState(false);
  const [detailFullscreen, setDetailFullscreen] = useState(false);
  const [detailSiteColumnWidth, setDetailSiteColumnWidth] = useState(() => {
    const savedWidth = Number(localStorage.getItem("abnormal-analysis-site-column-width"));
    return Number.isFinite(savedWidth) && savedWidth >= 160 ? savedWidth : 220;
  });
  const detailFullscreenTargetId = "abnormal-analysis-detail-fullscreen";

  useEffect(() => {
    const onFullscreenChange = () => {
      const element = document.getElementById(detailFullscreenTargetId);
      setDetailFullscreen(document.fullscreenElement === element);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const queryScope = ["abnormal-analysis", localStorage.getItem("user_id"), poolType];
  const sitesQuery = useQuery({
    queryKey: [...queryScope, "sites"],
    enabled: !!poolType,
    queryFn: async () => {
      const res = await fetchSiteAnomalySiteList(poolType);
      const data = res?.data as SiteAnomalySiteListResponse | null;
      return Array.isArray(data?.list) ? data.list : [];
    },
  });
  const trendQuery = useQuery({
    queryKey: [...queryScope, "trend", site?.siteCode ?? null],
    enabled: !!poolType,
    queryFn: async () => {
      const response = site
        ? await fetchSiteAnomalyStats(poolType, site.siteCode)
        : await fetchAllSiteAnomalyStats(poolType);
      return (response?.data as AllSiteAnomalyStatsResponse | SiteAnomalyStatsResponse | undefined) ?? null;
    },
  });
  const detailParams: AbnormalAnalysisDetailParams = {
    ...filters,
    siteName: site?.siteName,
    orderBy: detailOrderBy,
  };
  const machinesQuery = (params: AbnormalAnalysisDetailParams, page: number, pageSize: number) => ({
    queryKey: [...queryScope, "machines", params, page, pageSize],
    queryFn: async () => {
      const res = await fetchAbnormalAnalysisDetail(poolType, { ...params, page, pageSize });
      return (res?.data as AbnormalAnalysisDetailResponse | undefined) ?? null;
    },
  });
  const detailQuery = useQuery({
    ...machinesQuery(detailParams, detailPage, detailPageSize),
    enabled: !!poolType,
  });

  // 未筛选时任一页都带有完整的场地矿工号。筛选后复用未筛选首页，打开下拉框时再刷新。
  const hasFilters = Object.values(filters).some(Boolean);
  const unfilteredQuery = useQuery({
    ...machinesQuery({ siteName: site?.siteName, orderBy: "refreshTimeDesc" }, 1, 20),
    enabled: !!poolType && hasFilters && minerOpen,
  });
  const minerQuery = hasFilters ? unfilteredQuery : detailQuery;
  const minerGroups = minerQuery.data?.minerCode;
  const minerOptions = useMemo(() => {
    const codes = safeMinerCodeGroups(minerGroups)
      .filter((group) => !site || group.site === site.siteName)
      .flatMap((group) => group.minerCode);
    return Array.from(new Set(codes)).map((value) => ({ value, label: value }));
  }, [minerGroups, site]);

  const sites = sitesQuery.data ?? [];
  const detailList =
    !detailQuery.isError && Array.isArray(detailQuery.data?.list) ? detailQuery.data.list : [];
  const detailTotal = detailQuery.isError ? 0 : (detailQuery.data?.total ?? detailList.length);
  const selectSite = (next: SiteAnomalySiteListItem | null) => {
    if (next?.siteCode === site?.siteCode) return;
    setSite(next);
    setDetailPage(1);
    setDraft({});
    setFilters({});
  };
  const handleSearch = () => {
    setDetailPage(1);
    setFilters({
      ...draft,
      mac: draft.mac?.trim() || undefined,
      controlBoardSN: draft.controlBoardSN?.trim() || undefined,
      hashBoardSN: draft.hashBoardSN?.trim() || undefined,
    });
  };
  const handleReset = () => {
    setDetailPage(1);
    setDraft({});
    setFilters({});
  };

  const handleDetailFullscreen = () => {
    const element = document.getElementById(detailFullscreenTargetId);
    if (!element) return;
    if (document.fullscreenElement === element) {
      void document.exitFullscreen?.();
      return;
    }
    void element.requestFullscreen?.();
  };

  const handleDownload = async () => {
    if (detailExporting || !poolType) {
      return;
    }
    setDetailExporting(true);
    try {
      const res = await fetchAbnormalAnalysisDetailExport(poolType, detailParams);
      downloadExcelBlobResponse(
        res,
        `abnormal_analysis_detail_${new Date().toISOString().slice(0, 10)}.xlsx`,
      );
      message.success(t("下载成功"));
    } catch (error) {
      console.error("abnormalAnalysisDetail export error", error);
      message.error(t("下载失败，请稍后重试"));
    } finally {
      setDetailExporting(false);
    }
  };

  const columns: ColumnsType<AbnormalAnalysisDetailItem> = [
    {
      title: t("场地"),
      dataIndex: "site",
      key: "site",
      width: detailSiteColumnWidth,
      fixed: "left",
      onHeaderCell: () =>
        ({
          width: detailSiteColumnWidth,
          onColumnResize: (nextWidth: number) => {
            setDetailSiteColumnWidth(nextWidth);
            localStorage.setItem("abnormal-analysis-site-column-width", String(nextWidth));
          },
        }) as any,
      ellipsis: true,
      render: formatSnapshotText,
    },
    {
      title: t("MAC 地址"),
      dataIndex: "mac",
      key: "mac",
      width: 160,
      ellipsis: true,
      render: renderMacCell,
    },
    {
      title: t("控制板 SN"),
      dataIndex: "controlBoardSN",
      key: "controlBoardSN",
      width: 200,
      ellipsis: true,
      render: (text: string) => renderCopyableCell(text),
    },
    {
      title: t("机型"),
      dataIndex: "model",
      key: "model",
      width: 150,
      ellipsis: true,
      render: (text: string) => renderCopyableCell(text, renderWorkerTag(text)),
    },
    {
      title: t("算力板序列号"),
      dataIndex: "hashBoardSN",
      key: "hashBoardSN",
      width: 245,
      ellipsis: true,
      render: (values: string[]) => renderBoardSerials(values, filters.hashBoardSN),
    },
    {
      title: t("矿工号"),
      dataIndex: "minerCode",
      key: "minerCode",
      width: 180,
      ellipsis: true,
      render: (values: string[]) => {
        const text = safeStringArray(values).join(", ");
        return renderCopyableCell(text, renderWorkerTag(text));
      },
    },
    {
      title: t("IP 地址"),
      dataIndex: "ipAddress",
      key: "ipAddress",
      width: 180,
      ellipsis: true,
      render: (values: string[]) => renderCopyableCell(safeStringArray(values).join(", ")),
    },
    {
      title: t("是否下架"),
      dataIndex: "isDismantled",
      key: "isDismantled",
      width: 110,
      render: renderDetailTag,
    },
    {
      title: t("下架时间"),
      dataIndex: "dismantledTime",
      key: "dismantledTime",
      width: 180,
      render: formatSnapshotText,
    },
    {
      title: t("产权"),
      dataIndex: "assetOwnership",
      key: "assetOwnership",
      width: 100,
      render: renderDetailTag,
    },
    {
      title: t("刷新时间"),
      dataIndex: "refreshTime",
      key: "refreshTime",
      width: 180,
      fixed: "right",
      sorter: true,
      sortDirections: refreshTimeSortDirections,
      sortOrder: detailOrderBy === "refreshTimeDesc" ? ("descend" as const) : ("ascend" as const),
      render: formatSnapshotText,
    },
  ];

  // 昨日场地列表可能为空，仍要允许查阅其他时间段的统计和矿机明细。
  const siteState = monitorSiteState(
    sites.length > 0 ||
      !!site ||
      hasFilters ||
      detailPage > 1 ||
      hasAnomalyHistory(trendQuery.data) ||
      detailTotal > 0 ||
      detailList.length > 0 ||
      minerOptions.length > 0,
    sitesQuery.status,
    trendQuery.status,
    detailQuery.status,
  );
  if (siteState !== "ready") {
    return (
      <MonitorSiteState
        kind="anomalies"
        state={siteState}
        refreshing={sitesQuery.isFetching || trendQuery.isFetching || detailQuery.isFetching}
        onRefresh={() => {
          void sitesQuery.refetch();
          void trendQuery.refetch();
          void detailQuery.refetch();
        }}
      />
    );
  }

  const scopeLabel = site?.siteName ?? t("全部场地");
  const appliedAdvancedFilters = [
    filters.hashBoardSN && t("算力板序列号"),
    filters.refreshTimeFrom && t("统计起始时间"),
    filters.isDismantled && t("是否下架"),
    filters.assetOwnership && t("产权"),
  ].filter(Boolean);
  return (
    <div className="anomaly-page">
      <Overview
        site={site}
        onSelect={selectSite}
        sites={sites}
        sitesLoading={sitesQuery.isLoading}
        sitesError={sitesQuery.isError}
        retrySites={() => void sitesQuery.refetch()}
        stats={trendQuery.data?.stats}
        daily={trendQuery.data?.dailyLast30Days}
        trendLoading={trendQuery.isLoading}
        trendError={trendQuery.isError}
        retryTrend={() => void trendQuery.refetch()}
      />

      <section id={detailFullscreenTargetId} className="anomaly-panel anomaly-detail">
        <header className="anomaly-heading">
          <div className="anomaly-heading-group">
            <h2 className="m-0 shrink-0 text-lg font-semibold text-gray-800">{t("矿机明细")}</h2>
            <span className="anomaly-scope" title={scopeLabel}>
              {scopeLabel}
            </span>
          </div>
          <div className="anomaly-actions">
            <Button
              size="middle"
              icon={<DownloadOutlined />}
              onClick={handleDownload}
              loading={detailExporting}
              disabled={detailQuery.isError || !detailList.length}
            >
              {t("下载明细")}
            </Button>
            <Button
              type="text"
              icon={<ReloadOutlined />}
              loading={detailQuery.isFetching}
              onClick={() => void detailQuery.refetch()}
              title={t("刷新")}
              aria-label={t("刷新")}
            />
            <Button
              type="text"
              icon={detailFullscreen ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
              title={detailFullscreen ? t("退出全屏") : t("全屏")}
              aria-label={detailFullscreen ? t("退出全屏") : t("全屏")}
              onClick={handleDetailFullscreen}
            />
          </div>
        </header>
        <form
          className="anomaly-filter filter-form"
          onSubmit={(event) => {
            event.preventDefault();
            handleSearch();
          }}
        >
          <div className="anomaly-filter-main">
            <Select<string, { value: string; label: string }>
              classNames={{ popup: { root: "anomaly-site-options" } }}
              showSearch
              virtual={false}
              popupMatchSelectWidth={540}
              menuItemSelectedIcon={<CheckOutlined aria-hidden />}
              listHeight={320}
              getPopupContainer={() => (document.fullscreenElement as HTMLElement | null) ?? document.body}
              filterOption={(input, option) =>
                [option?.label, option?.value].some((text) =>
                  text?.toLowerCase().includes(input.trim().toLowerCase()),
                )
              }
              aria-label={t("场地")}
              value={site?.siteCode ?? ""}
              onChange={(code) => selectSite(sites.find((item) => item.siteCode === code) ?? null)}
              options={[
                { value: "", label: t("全部场地") },
                ...sites.map((item) => ({ value: item.siteCode, label: item.siteName })),
              ]}
            />
            <Input
              allowClear
              aria-label={t("MAC 地址")}
              placeholder={t("搜索 MAC 模糊匹配")}
              value={draft.mac ?? ""}
              onChange={(e) => setDraft({ ...draft, mac: e.target.value })}
            />
            <Input
              allowClear
              aria-label={t("控制板 SN")}
              placeholder={t("控制板 SN")}
              value={draft.controlBoardSN ?? ""}
              onChange={(e) => setDraft({ ...draft, controlBoardSN: e.target.value })}
            />
            <Select
              showSearch
              allowClear
              aria-label={t("矿工号")}
              placeholder={t("选择矿工号")}
              onOpenChange={setMinerOpen}
              loading={minerQuery.isFetching}
              value={draft.minerId}
              onChange={(minerId) => setDraft({ ...draft, minerId })}
              optionFilterProp="label"
              options={minerOptions}
            />
          </div>
          <div id="anomaly-advanced-filters" className="anomaly-filter-extra" hidden={!detailFilterExpanded}>
            <Input
              allowClear
              aria-label={t("算力板序列号")}
              placeholder={t("算力板序列号")}
              value={draft.hashBoardSN ?? ""}
              onChange={(e) => setDraft({ ...draft, hashBoardSN: e.target.value })}
            />
            <DatePicker
              showTime
              aria-label={t("统计起始时间")}
              placeholder={t("统计起始时间")}
              value={draft.refreshTimeFrom ? dayjs(draft.refreshTimeFrom) : null}
              onChange={(value) =>
                setDraft({ ...draft, refreshTimeFrom: value?.format("YYYY-MM-DD HH:mm:ss") })
              }
            />
            <label>
              {t("是否下架")}
              <Select<NonNullable<DetailFilters["isDismantled"]> | "">
                value={draft.isDismantled ?? ""}
                onChange={(value) => setDraft({ ...draft, isDismantled: value || undefined })}
                options={[
                  { value: "", label: t("全部") },
                  ...(["在架", "下架", "未知"] as const).map((value) => ({ value, label: t(value) })),
                ]}
              />
            </label>
            <label>
              {t("产权")}
              <Select<NonNullable<DetailFilters["assetOwnership"]> | "">
                value={draft.assetOwnership ?? ""}
                onChange={(value) => setDraft({ ...draft, assetOwnership: value || undefined })}
                options={[
                  { value: "", label: t("全部") },
                  ...(["自有", "非自有", "未知"] as const).map((value) => ({ value, label: t(value) })),
                ]}
              />
            </label>
          </div>
          <div className="anomaly-filter-actions">
            <Button type="primary" htmlType="submit" icon={<SearchOutlined />}>
              {t("搜索")}
            </Button>
            <Button onClick={handleReset}>{t("重置")}</Button>
            <Button
              className="anomaly-filter-toggle"
              htmlType="button"
              icon={<FilterOutlined aria-hidden />}
              title={
                appliedAdvancedFilters.length
                  ? t("当前筛选：") + appliedAdvancedFilters.join(" · ")
                  : undefined
              }
              aria-controls="anomaly-advanced-filters"
              aria-expanded={detailFilterExpanded}
              onClick={() => setDetailFilterExpanded((expanded) => !expanded)}
            >
              {t("高级筛选")}
              {appliedAdvancedFilters.length > 0 && (
                <span className="anomaly-filter-count">{appliedAdvancedFilters.length}</span>
              )}
              <DownOutlined className="anomaly-filter-chevron" aria-hidden />
            </Button>
          </div>
        </form>
        <div className="longdataTable min-w-0 px-4 pb-4">
          <Table
            loading={detailQuery.isLoading}
            columns={columns}
            dataSource={detailList}
            rowKey="id"
            components={{ header: { cell: ResizableHeaderCell } }}
            size="middle"
            bordered={false}
            scroll={{ x: 2000 }}
            onChange={(
              pagination: any,
              _filters: any,
              sorter: SorterResult<AbnormalAnalysisDetailItem> | SorterResult<AbnormalAnalysisDetailItem>[],
              extra: { action?: "paginate" | "sort" | "filter" },
            ) => {
              const activeSorter = Array.isArray(sorter) ? sorter[0] : sorter;
              const nextPage = pagination?.current ?? 1;
              const nextPageSize = pagination?.pageSize ?? detailPageSize;

              if (extra?.action === "paginate") {
                if (nextPage !== detailPage) setDetailPage(nextPage);
                if (nextPageSize !== detailPageSize) setDetailPageSize(nextPageSize);
                return;
              }

              if (extra?.action === "sort" && activeSorter?.columnKey === "refreshTime") {
                const nextOrderBy =
                  activeSorter.order === "ascend"
                    ? "refreshTimeAsc"
                    : activeSorter.order === "descend"
                      ? "refreshTimeDesc"
                      : detailOrderBy;

                if (nextOrderBy !== detailOrderBy) {
                  setDetailOrderBy(nextOrderBy);
                }
                if (detailPage !== 1) {
                  setDetailPage(1);
                }
              }
            }}
            pagination={{
              current: detailPage,
              pageSize: detailPageSize,
              total: detailTotal,
              showSizeChanger: true,
              pageSizeOptions: ["10", "20", "50", "100"],
              showTotal: (total) => t("共 {{total}} 条记录", { total }),
              locale: { items_per_page: t("条/页") },
            }}
            locale={{
              emptyText: detailQuery.isLoading ? null : detailQuery.isError ? (
                <RetryNotice retry={() => void detailQuery.refetch()} />
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={hasFilters || site ? t("暂无匹配数据") : t("暂无数据")}
                />
              ),
            }}
          />
        </div>
      </section>
    </div>
  );
}
