import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, ConfigProvider, DatePicker, message, Segmented, Space, Spin } from "antd";
import dayjs from "dayjs";
import {
  Activity,
  ChartPie,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  ImageDown,
  MapPin,
  Tags,
} from "lucide-react";
import { causes, chartRows, eventTypes, type ImpactMode, type ImpactReport, venueRows } from "./impact";
import { exportImage, exportTable } from "./impact-export";
import ImpactTable from "./ImpactTable";
import SimplePieChart from "./SimplePieChart";
import StackedBarChart from "./StackedBarChart";
import type { StatisticsData } from "./types";
import { useSelector, useSettingsStore } from "@/stores";
import { formatThousands } from "@/utils/format";

import "../impact.css";

import { t } from "@/locales";
import { fetchEventImpactDaily } from "@/pages/venue/api";

function ImpactSummary({ stats }: { stats?: StatisticsData }) {
  const main = stats?.main_impact_category;
  const key = eventTypes.find((type) => type === main);
  const category = key ? causes[key].label : main && t(main);
  return (
    <dl className="impact-summary">
      <div>
        <dt>
          <Activity size={18} />
          {t("总损失算力")}
        </dt>
        <dd>
          {stats ? formatThousands(stats.total_loss_hashrate) : "—"} <small>PH/s</small>
        </dd>
      </div>
      <div>
        <dt>
          <Tags size={18} />
          {t("主要影响类别")}
        </dt>
        <dd>{category || "—"}</dd>
      </div>
      <div>
        <dt>
          <MapPin size={18} />
          {t("受影响场地数")}
        </dt>
        <dd>{stats ? formatThousands(stats.affected_venue_count) : "—"}</dd>
      </div>
      <div>
        <dt>
          <FileText size={18} />
          {t("记录条数")}
        </dt>
        <dd>{stats ? formatThousands(stats.record_count) : "—"}</dd>
      </div>
    </dl>
  );
}

export default function AnalysisView() {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const [mode, setMode] = useState<ImpactMode>("daily");
  const [dates, setDates] = useState(() => ({
    daily: dayjs().subtract(1, "day"),
    monthly: dayjs().startOf("month"),
  }));
  const daily = mode === "daily";
  const selected = dates[mode];
  const period = selected.format(daily ? "YYYY-MM-DD" : "YYYY-MM");
  const changeDate = (value: dayjs.Dayjs) => setDates((prev) => ({ ...prev, [mode]: value }));
  const [saving, setSaving] = useState<"excel" | "image" | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const { data, isFetching, isError, refetch } = useQuery<ImpactReport>({
    queryKey: ["event-impact", poolType, mode, period, localStorage.getItem("user_id")],
    queryFn: async () => (await fetchEventImpactDaily(mode, poolType, period)).data,
    enabled: !!poolType,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const rows = useMemo(() => venueRows(data?.venue_stats ?? []), [data?.venue_stats]);
  const chart = useMemo(
    () => chartRows(mode, rows, data?.daily_stats ?? []),
    [mode, rows, data?.daily_stats],
  );
  const handleExport = async (kind: "excel" | "image") => {
    if (!data || !contentRef.current) return;
    setSaving(kind);
    try {
      if (kind === "excel") await exportTable(data.venue_stats ?? [], mode, period);
      else await exportImage(contentRef.current, mode, period);
    } catch {
      message.error(t("导出失败，请稍后重试"));
    } finally {
      setSaving(null);
    }
  };

  return (
    <ConfigProvider componentSize="middle">
      <div className="impact-view">
        <div className="impact-toolbar">
          <div className="impact-period">
            <Segmented<ImpactMode>
              value={mode}
              onChange={setMode}
              options={[
                { label: t("日维度"), value: "daily" },
                { label: t("月维度"), value: "monthly" },
              ]}
            />
            <Space.Compact>
              <Button
                aria-label={daily ? t("上一日") : t("上一月")}
                icon={<ChevronLeft size={15} />}
                onClick={() => changeDate(selected.subtract(1, daily ? "day" : "month"))}
              />
              <DatePicker
                key={mode}
                allowClear={false}
                picker={daily ? "date" : "month"}
                aria-label={daily ? t("选择日期") : t("选择月份")}
                value={selected}
                onChange={changeDate}
              />
              <Button
                aria-label={daily ? t("下一日") : t("下一月")}
                icon={<ChevronRight size={15} />}
                onClick={() => changeDate(selected.add(1, daily ? "day" : "month"))}
              />
            </Space.Compact>
            <Button
              type="link"
              onClick={() => changeDate(daily ? dayjs().subtract(1, "day") : dayjs().startOf("month"))}
            >
              {daily ? t("昨日") : t("本月")}
            </Button>
          </div>
          <div className="impact-export">
            <Button
              icon={<ImageDown size={15} />}
              loading={saving === "image"}
              disabled={!data || isFetching || !!saving}
              onClick={() => handleExport("image")}
            >
              {t("导出图片")}
            </Button>
            <Button
              type="primary"
              icon={<Download size={15} />}
              loading={saving === "excel"}
              disabled={!data?.venue_stats?.length || isFetching || !!saving}
              onClick={() => handleExport("excel")}
            >
              {t("导出表格")}
            </Button>
          </div>
        </div>
        {isError ? (
          <Alert
            showIcon
            type="error"
            message={t("事件影响数据加载失败")}
            action={
              <Button size="small" onClick={() => refetch()}>
                {t("重试")}
              </Button>
            }
          />
        ) : (
          <Spin spinning={isFetching} tip={t("加载中...")}>
            <div className="impact-report" ref={contentRef}>
              <ImpactSummary stats={data?.statistics} />
              <div className="impact-charts">
                <StackedBarChart key={poolType + period} data={chart} mode={mode} />
                <section className="impact-panel impact-chart">
                  <div className="impact-heading">
                    <h3>
                      <ChartPie size={16} />
                      {t("损失原因占比")}
                    </h3>
                  </div>
                  <SimplePieChart data={data?.cause_share ?? []} />
                </section>
              </div>
              <ImpactTable key={poolType} rows={rows} />
            </div>
          </Spin>
        )}
      </div>
    </ConfigProvider>
  );
}
