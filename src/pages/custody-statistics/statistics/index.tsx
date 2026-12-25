import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, ConfigProvider, Dropdown, message, Tooltip } from "antd";
import dayjs from "dayjs";
import {
  ChartPie,
  ChevronDown,
  CircleDollarSign,
  Download,
  Info,
  MapPin,
  PiggyBank,
  Table2,
  Zap,
} from "lucide-react";
import { useDailyHostingFeeRatioList, useMonthlyHostingFeeRatioList } from "../hook/hook";
import { defaultKeys } from "./components/columns";
import CustodyStatisticsTable from "./components/CustodyStatisticsTable";
import FeeFilters from "./components/FeeFilters";
import PeriodPicker from "./components/PeriodPicker";
import { exportFees } from "./export";
import {
  dailyWindow,
  defaultFilters,
  type FeeMode,
  type FeeRecord,
  filterFees,
  getPeriodRows,
  monthlyWindow,
  summarizeFees,
} from "./fees";
import { useSelector, useSettingsStore } from "@/stores";
import { formatAmount } from "@/utils/num";

import "./statistics.css";

import { t } from "@/locales";
import { fetchVenueList } from "@/pages/venue/api";

function FeeSummary({ summary, loading }: { summary: ReturnType<typeof summarizeFees>; loading: boolean }) {
  const { total, ratio, highVenues, savings } = summary;
  const items = [
    {
      name: t("总托管费"),
      icon: CircleDollarSign,
      value: total === null ? "—" : formatAmount(total, 2, "$", false),
    },
    {
      name: t("整体托管费占比"),
      icon: ChartPie,
      value: ratio === null ? "—" : ratio.toFixed(2) + "%",
      tip: t("当前筛选的托管费合计 ÷ 收益合计（USD）。收益为零时不计算。"),
    },
    {
      name: t("高托管费场地"),
      icon: MapPin,
      value: highVenues,
      tip: t("托管费占比超过 90% 的场地数，同一场地只计一次。"),
    },
    {
      name: t("预计节省费用"),
      icon: PiggyBank,
      value: savings === null ? "—" : formatAmount(savings, 2, "$", false),
      tip: t("按相同用电量估算，逐条汇总托管费 ×（1 − 预估执行单价 ÷ 正常托管单价）。价格不变时节省额为零。"),
    },
  ];
  return (
    <dl className="fee-summary" aria-busy={loading}>
      {items.map(({ name, icon: Icon, value, tip }) => (
        <div key={name}>
          <dt>
            <Icon className="fee-stat-icon" size={19} />
            {name}
            {tip && (
              <Tooltip title={tip}>
                <Info className="fee-info" tabIndex={0} size={13} aria-label={tip} />
              </Tooltip>
            )}
          </dt>
          <dd>{loading ? "—" : value}</dd>
        </div>
      ))}
    </dl>
  );
}

const noRecords: FeeRecord[] = [];

function Statistics({ poolType }: { poolType: string }) {
  const [mode, setMode] = useState<FeeMode>("day");
  const [days, setDays] = useState(1);
  const [month, setMonth] = useState(() => dayjs().subtract(1, "day").startOf("month"));
  const [filters, setFilters] = useState(defaultFilters);
  const [visible, setVisible] = useState(defaultKeys);
  const [exporting, setExporting] = useState(false);
  const monthly = mode === "month";
  const showDates = !monthly && days > 1;
  const daily = dailyWindow(days);
  const calendar = monthlyWindow(month);
  const { start, end } = monthly ? calendar : daily;
  const dailyReport = useDailyHostingFeeRatioList(daily.range, poolType, !monthly);
  const monthReport = useMonthlyHostingFeeRatioList(poolType, calendar.start, calendar.end, monthly);
  const report = monthly ? monthReport : dailyReport;
  const data: FeeRecord[] = Array.isArray(report.data?.data) ? report.data.data : noRecords;
  const records = useMemo(() => getPeriodRows(data, mode, start, end), [data, mode, start, end]);
  const venueOptions = useMemo(() => {
    const venues = new Map(records.map((row) => [row.venue_id, row.venue_name]));
    return Array.from(venues, ([value, label]) => ({ value, label })).sort((a, b) =>
      a.label.localeCompare(b.label),
    );
  }, [records]);

  // 部分版本的费用接口不返回收藏标记，用户开启收藏筛选时再读取当前组织的场地列表。
  const needsFavorites = filters.favorites && records.some((row) => row.collection == null);
  const favoriteQuery = useQuery({
    queryKey: ["venue-list", poolType],
    queryFn: () => fetchVenueList(poolType),
    enabled: needsFavorites,
    retry: false,
  });
  const rows = useMemo(() => {
    const list: { id: number; collection: number }[] = favoriteQuery.data?.data ?? [];
    const favorites = new Set(list.filter((row) => Number(row.collection) === 1).map((row) => row.id));
    return filterFees(records, filters, favorites);
  }, [records, filters, favoriteQuery.data]);
  const summary = useMemo(() => summarizeFees(rows), [rows]);
  const loading = report.isLoading || (needsFavorites && favoriteQuery.isLoading);
  const failed = report.isError ? report : needsFavorites && favoriteQuery.isError ? favoriteQuery : null;
  const filtered =
    filters.favorites || filters.highOnly || !!filters.venues.length || filters.discount !== "全部状态";
  const processing = !monthly && days === 1 && !loading && !report.data?.data && dayjs().hour() < 10;

  const download = async (format: "xlsx" | "csv") => {
    if (!rows.length || exporting || loading || failed) return;
    setExporting(true);
    try {
      await exportFees(
        rows,
        mode,
        monthly ? month.format("YYYY-MM") : days === 1 ? end : start + "_" + end,
        format,
      );
    } catch {
      message.error(t("导出费用统计数据失败"));
    } finally {
      setExporting(false);
    }
  };

  return (
    <ConfigProvider componentSize="middle">
      <div className="fee-statistics">
        <header className="fee-top">
          <h1>
            <Zap size={19} />
            {t("费用统计")}
          </h1>
          <PeriodPicker {...{ mode, days, month, setMode, setDays, setMonth }} />
          <div className="fee-download">
            <Dropdown.Button
              type="primary"
              icon={<ChevronDown size={15} aria-label={t("更多")} />}
              disabled={!rows.length || loading || !!failed || exporting}
              loading={exporting}
              onClick={() => download("xlsx")}
              trigger={["click"]}
              menu={{ items: [{ key: "csv", label: t("导出 CSV") }], onClick: () => download("csv") }}
            >
              <Download size={15} />
              {t("导出 Excel")}
            </Dropdown.Button>
          </div>
        </header>
        <FeeSummary summary={summary} loading={loading || !!failed} />
        <section className="fee-detail">
          <div className="fee-toolbar">
            <div className="fee-caption">
              <h2>
                <Table2 size={16} />
                {t("费用明细")}
              </h2>
              {!loading && !failed && <span>{t("{{length}} 个场地", { length: summary.venues })}</span>}
              <time>{start === end ? start : `${start} – ${end}`}</time>
            </div>
            <FeeFilters
              {...{ filters, visible, setVisible, monthly, showDates, filtered }}
              options={venueOptions}
              onChange={setFilters}
            />
          </div>
          {failed ? (
            <Alert
              type="error"
              showIcon
              message={failed === report ? t("获取费用统计数据失败") : t("收藏场地加载失败")}
              action={
                <Button size="small" onClick={() => failed.refetch()}>
                  {t("重试")}
                </Button>
              }
            />
          ) : processing ? (
            <Alert type="info" showIcon message={t("昨日数据处理中，请稍后查看或选择其他时间范围。")} />
          ) : (
            <CustodyStatisticsTable {...{ mode, rows, visible, showDates, loading, filtered }} />
          )}
        </section>
      </div>
    </ConfigProvider>
  );
}

export default function FeeStatisticsPage() {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  return <Statistics key={poolType} poolType={poolType} />;
}
