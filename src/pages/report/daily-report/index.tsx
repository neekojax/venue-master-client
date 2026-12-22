// 代码已包含 CSS：使用 TailwindCSS , 安装 TailwindCSS 后方可看到布局样式效果
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { DownloadOutlined } from "@ant-design/icons";
import { InfoCircleOutlined } from "@ant-design/icons";
import { ReloadOutlined } from "@ant-design/icons";
import { Button, DatePicker, Select, Switch, Table, Tag, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import { AlertTriangle, BarChart3, Database, ShieldCheck, TrendingUp, Warehouse } from "lucide-react";
import * as XLSX from "xlsx";
import antIcon from "@/assets/ant-icon.png";
import emptyAntIcon from "@/assets/empty-ant.png";
import ShareCell, { ShareError } from "@/components/reconciliation/ShareCell";
import { useReconciliation } from "@/components/reconciliation/useReconciliation";
// @ts-ignore
import FormulaTooltip from "@/components/tooltip/FormulaTooltip";
// @ts-ignore
import FormulaYouxiaolvTooltip from "@/components/tooltip/FormulaYouxiaolvTooltip";
import { useSelector, useSettingsStore } from "@/stores";
import { formatSettlementAmount } from "@/utils/format";

import { getLanguage, t } from "@/locales";
import ResizableHeaderCell from "@/pages/custody-statistics/statistics/components/ResizableHeaderCell";
import { SiteTableName } from "@/pages/mining/SiteTableName";
import { fetchDailyReport } from "@/pages/report/api.tsx";
import { dailyRates, rackHashrate } from "@/pages/report/machine-rates";

dayjs.extend(utc);
dayjs.extend(timezone);

interface DataType {
  key: string;
  siteId: string;
  siteName: string;
  settlementDate: string;
  organization: string;
  btcOutput24h: number;
  isOverclocked: number;
  theoreticalPower: number;
  overclockTheoreticalPower: number;
  power24h: number;
  effectiveRate24h: number;
  overclockEffectiveRate24h: number;
  effectiveRateT2: number;
  totalFailuresT1: number;
  totalFailuresT2: number;
  effectiveRateT3: number;
  totalMachines: number;
  rateMachines?: number;
  rateMachinesT2?: number;
  totalFailuresRate?: number;
  totalFailuresRateT2?: number;
  pendingRepairRate?: number;
  pendingRepairRateT2?: number;
  onRackHashRate?: number;
  onlineRatio: number;
  totalFailures: number;
  failures24h: number;
  failureRate24h: number;
  failureRateT2: number;
  failureRateT3: number;
  transferIncomplete?: boolean;
  powerImpact: number;
  impactRatio: number;
  outputImpact: number;
  limitImpactRate: number;
  highTemperatureRate: number;
  events: string;
  shelved: number;
  pendingRepair: string;
  anget_key: string;
  collection: number;
  status_of_filling: number;
  impactMachine: number;
  pendingRepairT2: number;
  forecastHashEfficiency: number;
  outputEfficiency: number;
}

const OVERCLOCK_TEXT_COLOR = "#1677ff";
const SHANGHAI_TIMEZONE = "Asia/Shanghai";

function renderOverclockMetric(
  primary: number,
  secondary: number,
  isOverclocked: number,
  digits: number,
  suffix = "",
) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f6f6f6",
          padding: "2px 10px",
          borderRadius: "8px",
          minWidth: "96px",
          fontWeight: "bold",
          fontSize: "12px",
        }}
      >
        {primary.toFixed(digits)}
        {suffix}
      </div>
      {isOverclocked === 1 ? (
        <div
          style={{
            border: `1px solid ${OVERCLOCK_TEXT_COLOR}`,
            color: OVERCLOCK_TEXT_COLOR,
            backgroundColor: "#f0f8ff",
            padding: "1px 10px",
            borderRadius: "999px",
            fontSize: "12px",
            fontWeight: "bold",
            whiteSpace: "nowrap",
          }}
        >
          {secondary.toFixed(digits)}
          {suffix}
        </div>
      ) : null}
    </div>
  );
}
// 是否启用T2：日报日期结束 38 小时后仍未填写，使用前一天数据。
function isUseT2(record: DataType, reportDate: string) {
  if (record.anget_key !== "" || record.status_of_filling !== 0) {
    return false;
  }

  const reportDay = dayjs.tz(reportDate, SHANGHAI_TIMEZONE).startOf("day");
  if (!reportDay.isValid()) {
    return false;
  }

  return !dayjs().tz(SHANGHAI_TIMEZONE).isBefore(reportDay.add(38, "hour"));
}

// 新增：封装 T1/T2 故障显示渲染函数（模块级别）
function renderFailureRateCell(text: number, record: DataType, reportDate: string) {
  const useT2 = isUseT2(record, reportDate);
  const failureCount = useT2 ? record.totalFailuresT2 : text;
  const rateStr = dailyRates(record, useT2).failure.toFixed(2);
  const isHighRate = parseFloat(rateStr) > 10;

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          backgroundColor: "#f6f6f6",
          padding: "2px 6px",
          borderRadius: "4px",
          flex: "1",
        }}
      >
        {record.anget_key !== "" ? (
          <img src={antIcon} alt="antIcon" style={{ width: 12, height: 12, marginRight: 4 }} />
        ) : record.status_of_filling === 0 ? (
          <>
            <span
              style={{
                backgroundColor: "#f5222d",
                color: "#fff",
                borderRadius: 2,
                padding: "0 4px",
                fontSize: 8,
                marginRight: 4,
              }}
            >
              NoFill
            </span>
          </>
        ) : (
          <img src={emptyAntIcon} alt="antIcon" style={{ width: 12, height: 12, marginRight: 4 }} />
        )}

        {useT2 ? (
          <span
            style={{
              backgroundColor: "orange",
              color: "#fff",
              borderRadius: 2,
              padding: "0 4px",
              fontSize: 8,
              marginRight: 4,
            }}
          >
            T2
          </span>
        ) : (
          // <Tag color="orange" style={{ marginRight: 4 }}>T2</Tag>
          <></>
        )}
        <span style={{ fontWeight: "bold", fontSize: "12px" }}>{failureCount}</span>
      </div>
      <div
        style={{
          backgroundColor: isHighRate ? "#fff2f0" : "#f0f8ff",
          border: `1px solid ${isHighRate ? "#ffccc7" : "#91caff"}`,
          color: isHighRate ? "#cf1322" : "#1677ff",
          padding: "1px 6px",
          borderRadius: "8px",
          fontSize: "11px",
          fontWeight: "bold",
          whiteSpace: "nowrap",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        {/* <Tag color={useT2 ? "orange" : "blue"} style={{ marginRight: 0 }}>{useT2 ? "T2占比" : "T1占比"}</Tag> */}
        {rateStr}%
      </div>
    </div>
  );
}

const App: React.FC = () => {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const [showCollectionOnly, setShowCollectionOnly] = useState(() => {
    // 初始化时从 localStorage 取值
    return localStorage.getItem("showCollectionOnly") === "true";
  });

  // 当值变化时写入 localStorage
  useEffect(() => {
    localStorage.setItem("showCollectionOnly", String(showCollectionOnly));
  }, [showCollectionOnly]);

  const tableRef = useRef<HTMLDivElement>(null);
  const [isTableFixed, setIsTableFixed] = useState(false);
  // const [hoveredRow, setHoveredRow] = useState<string | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      if (tableRef.current) {
        const tableTop = tableRef.current.getBoundingClientRect().top;
        setIsTableFixed(tableTop <= 0);
      }
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // 计算昨天的日期，格式为 'YYYY-MM-DD'
  const formattedDate = dayjs().tz(SHANGHAI_TIMEZONE).subtract(1, "day").format("YYYY-MM-DD"); // 格式化为 'YYYY-MM-DD'

  const [selectedDate, setSelectedDate] = useState<string | string[]>(formattedDate);
  const [reloadTick, setReloadTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selectedSites, setSelectedSites] = useState<string[]>([]);
  const [siteNameColumnWidth, setSiteNameColumnWidth] = useState<number>(() => {
    const storedWidth = localStorage.getItem("daily-report-site-name-column-width");
    return storedWidth ? Number(storedWidth) || 250 : 250;
  });
  const reportDate = Array.isArray(selectedDate)
    ? selectedDate[0] || formattedDate
    : selectedDate || formattedDate;
  const handleSitesChange = (value: string[]) => {
    setSelectedSites(value);
  };

  const [statistics, setStatistics] = useState<any>({}); // 初始化为对象
  const [data, setData] = useState<DataType[]>([]); // 数据状态
  const [filteredData, setFilteredData] = useState<DataType[]>([]); // 筛选后的数据
  const [siteOptions, setSiteOptions] = useState<{ value: string; label: string }[]>([]);

  // const save = async (record: DataType, text: string) => {
  //   try {
  //     const date = selectedDate || formattedDate; // formattedDate 是昨天的日期
  //     // 调用接口，启动数据保存
  //     const updatedData: ReportUpdateParam = {
  //       venue_name: record.siteName,
  //       total_failures: Number(text),
  //     };

  //     const res = await updateReport(poolType, date, updatedData);

  //     if (res?.data) {
  //       message.success("更新成功");
  //       setData((data) =>
  //         data.map((item) => (item.key === record.key ? { ...item, totalFailures: Number(text) } : item)),
  //       );
  //     }
  //   } catch (errInfo) {
  //     console.log("Save failed:", errInfo);
  //   }
  // };

  const shares = useReconciliation({ start: reportDate, end: reportDate, reloadTick });
  const settlementCell = (value: number, record: DataType, metric: "profit_btc" | "hashrate_ths") => {
    const formatted = formatSettlementAmount(value.toFixed(metric === "profit_btc" ? 8 : 6));
    if (record.organization !== poolType || record.settlementDate !== reportDate) return formatted;
    return (
      <ShareCell
        key={poolType + reportDate}
        metric={metric}
        data={shares.sites?.get(String(record.key))?.days.get(reportDate)}
      >
        {formatted}
      </ShareCell>
    );
  };

  const columns: ColumnsType<DataType> = [
    // {
    //   title: "场地编号",
    //   dataIndex: "siteId",
    //   key: "siteId",
    //   fixed: "left",
    //   width: 100,
    // },
    {
      title: t("场地名"),
      dataIndex: "siteName",
      key: "siteName",
      fixed: "left",
      width: siteNameColumnWidth,
      onHeaderCell: () =>
        ({
          width: siteNameColumnWidth,
          onColumnResize: (nextWidth: number) => {
            setSiteNameColumnWidth(nextWidth);
            localStorage.setItem("daily-report-site-name-column-width", String(nextWidth));
          },
        }) as any,
      render: (text: string, record: DataType) => {
        const isSpecialVenue = text === "Arct-HF01-J XP-AR-US" || text === "ARCT Technologies-HF02-AR-US";
        return (
          <SiteTableName name={text}>
            {isSpecialVenue && (
              <Tag color="red" className="!m-0 shrink-0">
                {t("补充")}
              </Tag>
            )}
            <Tooltip title={text} trigger={["hover", "focus"]}>
              <Link
                to={`/venue/detail/${record.key}`}
                className={`min-w-0 truncate text-blue-500 hover:underline ${isSpecialVenue ? "font-bold" : "font-normal"}`}
              >
                {text}
              </Link>
            </Tooltip>
          </SiteTableName>
        );
      },
    },
    {
      title: t("24H产出(BTC)"),
      dataIndex: "btcOutput24h",
      key: "btcOutput24h",
      width: 165,
      align: "left",
      render: (value, record) => settlementCell(value, record, "profit_btc"),
      sorter: (a, b) => a.btcOutput24h - b.btcOutput24h,
    },
    {
      title: t("产出效率(BTC/EH)"),
      dataIndex: "outputEfficiency",
      key: "outputEfficiency",
      width: 170,
      align: "left",
      render: (value) => `${value.toFixed(4)}`,
      sorter: (a, b) => a.outputEfficiency - b.outputEfficiency,
    },
    {
      title: (
        <span>
          {t("理论算力(E)")}
          <span style={{ marginLeft: 4 }}>{t("/ 变频")}</span>
        </span>
      ),
      dataIndex: "theoreticalPower",
      key: "theoreticalPower",
      width: 210,
      align: "left",
      render: (_value, record) =>
        renderOverclockMetric(
          record.theoreticalPower,
          record.overclockTheoreticalPower,
          record.isOverclocked,
          6,
        ),
      sorter: (a, b) => a.theoreticalPower - b.theoreticalPower,
    },
    {
      title: t("24H算力(E)"),
      dataIndex: "power24h",
      key: "power24h",
      width: 145,
      align: "left",
      render: (value, record) => settlementCell(value, record, "hashrate_ths"),
      sorter: (a, b) => a.power24h - b.power24h,
    },
    {
      title: (
        <span>
          {t("24H有效率")}
          <span style={{ marginLeft: 4 }}>{t("/ 变频")}</span>
        </span>
      ),
      dataIndex: "effectiveRate24h",
      key: "effectiveRate24h",
      width: 210,
      align: "left",
      render: (_value, record) =>
        record.transferIncomplete ? (
          <span className="text-amber-700">{t("数据不完整")}</span>
        ) : (
          renderOverclockMetric(
            record.effectiveRate24h,
            record.overclockEffectiveRate24h,
            record.isOverclocked,
            2,
            "%",
          )
        ),
      sorter: (a, b) => a.effectiveRate24h - b.effectiveRate24h,
    },
    {
      title: <span className="whitespace-nowrap">{t("托管台数")}</span>,
      dataIndex: "totalMachines",
      key: "totalMachines",
      width: 160,
      align: "left",
      render: (value) => value.toLocaleString(),
      sorter: (a, b) => a.totalMachines - b.totalMachines,
    },
    {
      title: (
        <div style={{ display: "flex" }}>
          <span>{t("在架有效率")}</span>
          <FormulaTooltip />
        </div>
      ),
      dataIndex: "onlineRatio",
      key: "onlineRatio",
      width: 145,
      align: "left",
      render: (value: number, record) => (
        <div style={{ display: "flex", alignItems: "left", justifyContent: "flex-start" }}>
          <span>{value.toFixed(2)}%</span>

          {record.anget_key === "" && (
            <Tooltip
              styles={{ body: { maxWidth: "none", padding: 8 } }}
              placement="top"
              title={
                <div style={{ maxWidth: 250 }}>
                  <div style={{ fontSize: "14px", lineHeight: 1.6 }}>
                    <div>
                      <b>{t("24小时算力：")}</b>
                      {record.power24h}
                    </div>
                    <div>
                      <b>{t("托管台数：")}</b>
                      {record.totalMachines}
                    </div>
                    {record.rateMachines != null && record.rateMachines !== record.totalMachines && (
                      <div>
                        <b>{t("分成前托管台数")} </b>
                        {record.rateMachines.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </div>
                    )}
                    <div>
                      <b>{t("理论算力：")}</b>
                      {record.theoreticalPower}
                    </div>
                    <div>
                      <b>{t("总故障数：")}</b>
                      {record.totalFailuresT1}
                    </div>
                    <div>
                      <b>{t("不可抗力影响台数：")}</b>
                      {record.impactMachine}
                    </div>
                  </div>
                </div>
              }
            >
              <InfoCircleOutlined style={{ marginLeft: 4, color: "#999" }} />
            </Tooltip>
          )}
        </div>
      ),
      sorter: (a, b) => a.onlineRatio - b.onlineRatio,
      // render: (value) => `${value.toFixed(2)}%`,
    },
    {
      title: (
        <div style={{ display: "flex" }}>
          <span>{t("净有效率")}</span>
          <FormulaYouxiaolvTooltip />
        </div>
      ),
      dataIndex: "forecastHashEfficiency",
      key: "forecastHashEfficiency",
      width: 140,
      align: "left",
      render: (value) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.forecastHashEfficiency - b.forecastHashEfficiency,
    },
    {
      title: t("T-1总故障数/占比"),
      dataIndex: "totalFailuresT1",
      key: "totalFailuresT1",
      width: 170,
      align: "center",
      render: (text: number, record: DataType) => renderFailureRateCell(text, record, reportDate),
      sorter: (a, b) => a.totalFailuresT1 - b.totalFailuresT1,
    },
    {
      title: t("24H故障数/占比"),
      dataIndex: "failures24h",
      key: "failures24h",
      width: 170,
      align: "center",
      render: (value, record) => {
        const failureRate = record.failureRate24h;
        const isHighRate = failureRate > 10; // 24小时故障率超过5%标红

        return (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                backgroundColor: "#f6f6f6",
                padding: "2px 6px",
                borderRadius: "4px",
                flex: "1",
              }}
            >
              <span style={{ fontWeight: "bold", fontSize: "12px" }}>{value.toLocaleString()}</span>
            </div>
            <div
              style={{
                backgroundColor: isHighRate ? "#fff2f0" : "#f0f8ff",
                border: `1px solid ${isHighRate ? "#ffccc7" : "#91caff"}`,
                color: isHighRate ? "#cf1322" : "#1677ff",
                padding: "1px 6px",
                borderRadius: "8px",
                fontSize: "11px",
                fontWeight: "bold",
                whiteSpace: "nowrap",
              }}
            >
              {failureRate.toFixed(2)}%
            </div>
          </div>
        );
      },
      sorter: (a, b) => a.failures24h - b.failures24h,
    },
    {
      title: t("24H上架数"),
      dataIndex: "shelved",
      key: "shelved",
      width: 138,
      align: "left",
      render: (value) => value.toLocaleString(),
    },
    {
      title: t("T-2故障数/占比"),
      dataIndex: "totalFailuresT2",
      key: "totalFailuresT2",
      width: 150,
      align: "center",
      render: (text, record) => {
        const failureRate = dailyRates(record, true).failure;
        const isHighRate = failureRate > 10; // 故障率超过20%标红

        return (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                backgroundColor: "#f6f6f6",
                padding: "2px 6px",
                borderRadius: "4px",
                flex: "1",
              }}
            >
              {record.anget_key !== "" ? (
                <img src={antIcon} alt="antIcon" style={{ width: 14, height: 14, marginRight: 3 }} />
              ) : (
                <img src={emptyAntIcon} alt="antIcon" style={{ width: 14, height: 14, marginRight: 3 }} />
              )}
              <span style={{ fontWeight: "bold", fontSize: "12px" }}>{text}</span>
            </div>
            <div
              style={{
                backgroundColor: isHighRate ? "#fff2f0" : "#f0f8ff",
                border: `1px solid ${isHighRate ? "#ffccc7" : "#91caff"}`,
                color: isHighRate ? "#cf1322" : "#1677ff",
                padding: "1px 6px",
                borderRadius: "8px",
                fontSize: "11px",
                fontWeight: "bold",
                whiteSpace: "nowrap",
              }}
            >
              {failureRate.toFixed(2)}%
            </div>
          </div>
        );
      },
      sorter: (a, b) => dailyRates(a, true).failure - dailyRates(b, true).failure,
    },
    {
      title: t("待修数/占比"),
      dataIndex: "pendingRepair",
      key: "pendingRepair",
      width: 150,
      align: "center",
      render: (value, record) => {
        const useT2 = isUseT2(record, reportDate);
        const pendingRepairNum = useT2 ? record.pendingRepairT2 : value;
        const repairRate = dailyRates(record, useT2).pending.toFixed(2);
        const isHighRate = parseFloat(repairRate) > 10; // 待修率超过5%标红
        return (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                backgroundColor: "#f6f6f6",
                padding: "2px 6px",
                borderRadius: "4px",
                flex: "1",
              }}
            >
              {useT2 ? (
                <span
                  style={{
                    backgroundColor: "orange",
                    color: "#fff",
                    borderRadius: 2,
                    padding: "0 4px",
                    fontSize: 8,
                    marginRight: 4,
                  }}
                >
                  T2
                </span>
              ) : (
                // <Tag color="orange" style={{ marginRight: 4 }}>T2</Tag>
                <></>
              )}
              <span style={{ fontWeight: "bold", fontSize: "12px" }}>
                {pendingRepairNum.toLocaleString()}
              </span>
            </div>
            <div
              style={{
                backgroundColor: isHighRate ? "#fff2f0" : "#f0f8ff",
                border: `1px solid ${isHighRate ? "#ffccc7" : "#91caff"}`,
                color: isHighRate ? "#cf1322" : "#1677ff",
                padding: "1px 6px",
                borderRadius: "8px",
                fontSize: "11px",
                fontWeight: "bold",
                whiteSpace: "nowrap",
              }}
            >
              {repairRate}%
            </div>
          </div>
        );
      },
      sorter: (a, b) => {
        const rateA = dailyRates(a, isUseT2(a, reportDate)).pending;
        const rateB = dailyRates(b, isUseT2(b, reportDate)).pending;
        return rateA - rateB;
      },
    },
    {
      title: t("影响算力(E)"),
      dataIndex: "powerImpact",
      key: "powerImpact",
      width: 130,
      align: "left",
      render: (value, row) => (row.transferIncomplete ? "—" : value.toFixed(6)),
      sorter: (a, b) => a.powerImpact - b.powerImpact,
    },
    {
      title: <span className="whitespace-nowrap">{t("影响占比")}</span>,
      dataIndex: "impactRatio",
      key: "impactRatio",
      width: 160,
      align: "left",
      render: (value, row) => (row.transferIncomplete ? "—" : `${value.toFixed(2)}%`),
      sorter: (a, b) => a.impactRatio - b.impactRatio,
    },
    {
      title: t("影响产出(BTC)"),
      dataIndex: "outputImpact",
      key: "outputImpact",
      width: 145,
      align: "left",
      render: (value, row) => (row.transferIncomplete ? "—" : value.toFixed(8)),
      sorter: (a, b) => a.outputImpact - b.outputImpact,
    },
    {
      title: t("限电影响"),
      dataIndex: "limitImpactRate",
      key: "limitImpactRate",
      width: 140,
      align: "left",
      // render: (value) => value.toFixed(8),
      render: (value) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.limitImpactRate - b.limitImpactRate,
    },
    {
      title: t("高温影响"),
      dataIndex: "highTemperatureRate",
      key: "highTemperatureRate",
      width: 140,
      align: "left",
      // render: (value) => value.toFixed(8),
      render: (value) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.highTemperatureRate - b.highTemperatureRate,
    },
    {
      title: t("事件描述"),
      dataIndex: "events",
      key: "events",
      width: 400,
      align: "left",
      render: (text) => (
        <Tooltip title={text}>
          <div className="line-clamp-2">{text}</div>
        </Tooltip>
      ),
    },
  ];

  useEffect(() => {
    let active = true;
    const fetchReportData = async () => {
      const dateToFetch = Array.isArray(selectedDate) ? selectedDate[0] : selectedDate; // formattedDate 是昨天的日期
      try {
        setLoading(true);
        const reportData = await fetchDailyReport(poolType, dateToFetch);
        if (!active) return;

        // 检查 reportData 中的 data 属性是否有效
        if (reportData && reportData.data && reportData.data.dailyReportStatistics) {
          const dailyReportStatistics = reportData.data.dailyReportStatistics;
          const summary = reportData.data.summary;

          // 转换 dailyReportStatistics 为适合的格式
          const formattedData: DataType[] = Object.keys(dailyReportStatistics).map((key) => {
            const venue = dailyReportStatistics[key];
            return {
              key: key,
              siteId: venue.venue_code,
              siteName: venue.venue_name,
              settlementDate: dateToFetch,
              organization: poolType,
              btcOutput24h: venue.btcOutput24h || 0,
              isOverclocked: Number(venue.isOverclocked ?? venue.is_overclocked ?? 0),
              theoreticalPower: venue.theoreticalPower || 0,
              overclockTheoreticalPower: venue.overclockTheoreticalPower || 0,
              power24h: venue.power24h || 0,
              effectiveRate24h: venue.effectiveRate24h || 0, // 转换为小数形式
              overclockEffectiveRate24h: venue.overclockEffectiveRate24h || 0,
              forecastHashEfficiency: venue.forecastHashEfficiency || 0, // 转换为小数形式
              effectiveRateT2: venue.effectiveRateT2 || 0,
              effectiveRateT3: venue.effectiveRateT3 || 0,
              totalFailuresT1: venue.totalFailuresT1 || 0,
              totalFailuresT2: venue.totalFailuresT2 || 0,
              pendingRepairT2: venue.pendingRepairT2 || 0,
              totalMachines: venue.totalMachines || 0,
              rateMachines: venue.rateMachines,
              rateMachinesT2: venue.rateMachinesT2,
              totalFailuresRate: venue.totalFailuresRate,
              totalFailuresRateT2: venue.totalFailuresRateT2,
              pendingRepairRate: venue.pendingRepairRate,
              pendingRepairRateT2: venue.pendingRepairRateT2,
              onRackHashRate: venue.onRackHashRate,
              onlineRatio: venue.onlineRatio || 0,
              totalFailures: venue.totalFailures || 0,
              failures24h: venue.failures24h || 0,
              failureRate24h: venue.failureRate24h || 0,
              failureRateT2: venue.failureRateT2 || 0,
              failureRateT3: venue.failureRateT3 || 0,
              transferIncomplete: venue.transferIncomplete,
              powerImpact: venue.powerImpact || 0,
              impactRatio: venue.impactRatio || 0, // 转换为小数形式
              outputImpact: venue.outputImpact || 0,
              limitImpactRate: venue.limitImpactRate || 0,
              highTemperatureRate: venue.highTemperatureRate || 0,
              // "限电影响": item.limitImpactRate,
              // "高温影响": item.highTemperatureRate,
              events: venue.events || "",
              shelved: Number(venue.shelved ?? 0),
              pendingRepair: venue.pendingRepair || 0,
              anget_key: venue.anget_key || "",
              collection: venue.collection || 0,
              impactMachine: venue.impactMachine || 0,
              status_of_filling: venue.status_of_filling || 0,
              outputEfficiency: venue.outputEfficiency || 0,
            };
          });

          // 更新状态
          setData(formattedData);
          setFilteredData(formattedData); // 初始化筛选后的数据

          // 动态生成场地选项
          const options = formattedData.map((site) => ({
            value: site.siteName,
            label: site.siteName,
          }));
          // 过滤掉重复的场地选项
          const uniqueOptions = Array.from(new Map(options.map((item) => [item.value, item])).values());
          setSiteOptions(uniqueOptions);

          setStatistics({
            averageEfficiency: summary.averageEffectiveRate || 0,
            averageEffectiveRateNoWarehouse: summary.averageEffectiveRateNoWarehouse || 0,
            averageForecastEfficiency: summary.averageForecastEfficiency || 0,
            // formattedData.length > 0
            //   ? formattedData.reduce((sum, i) => sum + (Number(i.forecastHashEfficiency) || 0), 0) /
            //   formattedData.length
            //   : 0,
            totalBtcOutput: summary.totalBtcOutput || 0,
            totalFailures24h: summary.totalFailures24h || 0,
            totalImpactOutput: summary.totalImpactOutput || 0,
            totalMachines: summary.totalMachines || 0,
            totalFailureRate: summary.totalFailureRate,
            totalPendingRepairRate: summary.totalPendingRepairRate,
            totalOnlineRatio: summary.totalOnlineRatio,
            totalPower24h: summary.totalPower24h || 0,
            totalPowerImpact: summary.totalPowerImpact || 0,
            totalTheoreticalPower: summary.totalTheoreticalPower || 0,
            totalCloudPower24h: summary.totalCloudPower24h || 0,
            totalLeasedPower24h: summary.totalLeasedPower24h || 0,
            cloudPowerRatio: summary.cloudPowerRatio || 0,
            totalLimitImpactPower: summary.totalLimitImpactPower || 0,
            totalLowPowerImpactPower: summary.totalLowPowerImpactPower || 0,
            totalWithdrawImpactPower: summary.totalWithdrawImpactPower || 0,
            averageForecastEfficiencyNoWarehouse: summary.averageForecastEfficiencyNoWarehouse || 0,
          });
        }
      } catch (_error) {
        void _error;
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchReportData();
    return () => {
      active = false;
    };
  }, [selectedDate, poolType, reloadTick]);

  // useEffect(() => {
  //   // 筛选数据
  //     // 2️⃣ 收藏过滤
  //   const matchesCollection = !showCollectionOnly || item.collection === 1;)

  //   if (selectedSites.length > 0) {
  //     console.log(selectedSites);
  //     const filtered = data.filter((item) => selectedSites.includes(item.siteName));
  //     // setFilteredData(filtered);
  //     setFilteredData(filtered.sort((a, b) => a.siteName.localeCompare(b.siteName))); // 按 siteName 排序
  //   } else {
  //     // setFilteredData(data); // 如果没有选择场地，显示所有数据
  //     setFilteredData(data.sort((a, b) => a.siteName.localeCompare(b.siteName))); // 按 siteName 排序
  //   }
  // }, [selectedSites, data, showCollectionOnly]);
  useEffect(() => {
    let filtered = data;

    // 1️⃣ 按场地筛选
    if (selectedSites.length > 0) {
      filtered = filtered.filter((item) => selectedSites.includes(item.siteName));
    }

    // 2️⃣ 按收藏筛选
    if (showCollectionOnly) {
      filtered = filtered.filter((item) => item.collection === 1);
    }

    // 3️⃣ 排序
    filtered = filtered.sort((a, b) => a.siteName.localeCompare(b.siteName));

    setFilteredData(filtered);
  }, [selectedSites, data, showCollectionOnly]);

  // 在 CANG 以外的池型隐藏“净有效率”列
  const columnsToRender: ColumnsType<DataType> =
    poolType === "CANG" ? columns : columns.filter((c) => c.key !== "forecastHashEfficiency");
  // 导出数据为 CSV 的函数
  const exportToCSV = () => {
    const data = filteredData.map((item) => ({
      // "场地编号": item.siteId,
      场地名: item.siteName,
      "24小时产出（BTC）": formatSettlementAmount(item.btcOutput24h.toFixed(8)),
      "产出效率(BTC/EH)": item.outputEfficiency.toFixed(4),
      "理论算力（E）": item.theoreticalPower.toFixed(6),
      变频理论算力: (item.isOverclocked === 1
        ? item.overclockTheoreticalPower
        : item.theoreticalPower
      ).toFixed(6),
      "24小时算力（E）": formatSettlementAmount(item.power24h.toFixed(8)),
      "24小时有效率": item.transferIncomplete ? "—" : item.effectiveRate24h.toFixed(2) + "%",
      变频24小时有效率:
        (item.isOverclocked === 1 ? item.overclockEffectiveRate24h : item.effectiveRate24h).toFixed(2) + "%",
      // "T-2日有效率": item.effectiveRateT2.toFixed(2) + "%",
      // "T-3日有效率": item.effectiveRateT3.toFixed(2) + "%",
      托管台数: item.totalMachines.toLocaleString(),
      在架有效率: item.transferIncomplete ? "—" : item.onlineRatio.toFixed(2) + "%",
      "在架算力(E)": rackHashrate({ ...item, totalFailures: item.totalFailuresT1 }).toFixed(6),
      // 总故障台数: item.totalFailures.toLocaleString(),
      "24小时故障数": item.failures24h.toLocaleString(),
      "24小时上架数": item.shelved.toLocaleString(),
      "24小时故障率": item.failureRate24h.toFixed(2) + "%",
      ...(poolType === "CANG" ? { 净有效率: item.forecastHashEfficiency.toFixed(2) + "%" } : {}),
      "T-1故障数": isUseT2(item, reportDate)
        ? item.totalFailuresT2.toLocaleString()
        : item.totalFailuresT1.toLocaleString(),
      "T-1故障率": dailyRates(item, isUseT2(item, reportDate)).failure.toFixed(2) + "%",
      "T-2故障数": item.totalFailuresT2.toLocaleString(),
      "T-2故障率": dailyRates(item, true).failure.toFixed(2) + "%",
      待修数: isUseT2(item, reportDate)
        ? item.pendingRepairT2.toLocaleString()
        : item.pendingRepair.toLocaleString(),
      待修情况: dailyRates(item, isUseT2(item, reportDate)).pending.toFixed(2) + "%",
      "影响算力（E）": item.transferIncomplete ? "—" : item.powerImpact.toFixed(8),
      影响占比: item.transferIncomplete ? "—" : item.impactRatio.toFixed(2) + "%",
      "影响产出（BTC）": item.transferIncomplete ? "—" : item.outputImpact.toFixed(8),
      限电影响: item.limitImpactRate + "%",
      高温影响: item.highTemperatureRate + "%",
      限电算力: ((item.theoreticalPower * 1e6 * item.limitImpactRate) / 100).toFixed(2) + "Th/s", //record.theoreticalPower * 1e6 * value / 100
      高温算力: ((item.theoreticalPower * 1e6 * item.highTemperatureRate) / 100).toFixed(2) + "Th/s", //item.highTemperatureRate,
      事件描述: item.events,
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();

    // 设置表头样式
    const headerStyle = {
      fill: {
        fgColor: { rgb: "00BFFF" }, // 背景色：亮蓝色
      },
      font: {
        color: { rgb: "FFFFFF" }, // 字体颜色：白色
        bold: true, // 粗体
      },
    };

    // 应用样式到表头
    const ref = worksheet["!ref"];
    if (ref) {
      // 确保 ref 是有效的
      const range = XLSX.utils.decode_range(ref);
      for (let col = range.s.c; col <= range.e.c; col++) {
        const cellAddress = XLSX.utils.encode_cell({ r: 0, c: col });
        if (!worksheet[cellAddress]) continue;
        worksheet[cellAddress].s = headerStyle;
      }
    }

    const widthsByHeader: Record<string, number> = {
      场地名: 30,
      "24小时产出（BTC）": 20,
      "产出效率(BTC/EH)": 28,
      "理论算力（E）": 28,
      变频理论算力: 20,
      "24小时算力（E）": 20,
      "24小时有效率": 22,
      变频24小时有效率: 20,
      "影响算力（E）": 20,
      事件描述: 50,
    };
    worksheet["!cols"] = Object.keys(data[0] ?? {}).map((header) => ({ wch: widthsByHeader[header] ?? 15 }));

    XLSX.utils.book_append_sheet(workbook, worksheet, t("运营日报"));
    XLSX.writeFile(workbook, t("运营日报_{{selectedDate}}.xlsx", { selectedDate: selectedDate }));
  };

  return (
    <div className="min-h-screen">
      <div className="mx-auto">
        {data.some((row) => row.transferIncomplete) && (
          <div className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {t("关联账户缺少结算或理论算力，汇总仅反映已收到的数据，暂不计算缺失部分的影响。")}
          </div>
        )}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold text-gray-800">
              {t("运营日报")}
              <span className="text-sm text-gray-500 ml-2"> ({selectedDate || formattedDate})</span>
            </h1>
            <div className="flex items-center gap-2">
              <DatePicker
                className="w-40"
                placeholder={t("选择日期")}
                onChange={(_: any, dateString: string | string[]) => {
                  setSelectedDate(dateString);
                }}
              />
              <button
                type="button"
                title={t("刷新数据")}
                onClick={() => setReloadTick((n) => n + 1)}
                className="px-2 py-1 rounded border border-gray-300 hover:bg-gray-100 text-gray-700"
              >
                <ReloadOutlined />
              </button>
            </div>
          </div>
          <div className="mt-6 flex flex-row gap-5 overflow-x-auto">
            <div className="relative flex-1 basis-0 bg-white border border-slate-200 rounded-2xl p-5 flex items-center gap-4 hover:border-slate-300 hover:shadow-sm transition-all h-28">
              <div className="p-3 bg-slate-50 rounded-xl shrink-0 shadow-inner">
                <ShieldCheck className="text-emerald-500 w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-black text-slate-400 uppercase tracking-tighter truncate flex justify-between items-center">
                  <span className="flex items-center gap-1">
                    {t("平均有效率")}
                    <Tooltip title={t("不含租赁算力、仓库算力、待撤场算力")}>
                      <span className="w-3.5 h-3.5 rounded-full border border-slate-300 text-slate-400 flex items-center justify-center text-[9px] font-bold cursor-pointer hover:bg-slate-100 hover:text-slate-600 transition-colors">
                        !
                      </span>
                    </Tooltip>
                  </span>
                  {/* <Tooltip
                    title={
                      <div className="text-xs">
                        <div>平均有效率(含仓库)：{(statistics.averageEfficiency || 0).toFixed(2)}%</div>
                        <div>净有效率(含仓库)：{(statistics.averageForecastEfficiency || 0).toFixed(2)}%</div>
                      </div>
                    }
                  >
                    <div className="w-3.5 h-3.5 rounded-full border border-slate-300 text-slate-400 flex items-center justify-center text-[9px] font-bold cursor-pointer hover:bg-slate-100 hover:text-slate-600 transition-colors">
                      !
                    </div>
                  </Tooltip> */}
                </div>
                <div className="flex items-baseline gap-0.5 leading-none mt-1.5">
                  <span className="text-2xl font-black text-slate-900 tracking-tighter">
                    {/* {(statistics.averageEfficiency || 0).toFixed(2)}% */}
                    {(statistics.averageEffectiveRateNoWarehouse || 0).toFixed(2)}%
                  </span>
                </div>
                <Tooltip
                  title={t("净有效率 {{value}}%", {
                    value: (statistics.averageForecastEfficiencyNoWarehouse || 0).toFixed(2),
                  })}
                  placement="top"
                >
                  <div
                    className={`text-[10px] text-slate-400 font-bold mt-2 uppercase tracking-tighter ${
                      getLanguage() === "en" ? "w-[140px] truncate" : "truncate"
                    }`}
                  >
                    {t("净有效率 {{value}}%", {
                      value: (statistics.averageForecastEfficiencyNoWarehouse || 0).toFixed(2),
                    })}
                  </div>
                </Tooltip>
                {statistics.totalCloudPower24h != 0 && (
                  <div className="text-[10px] text-slate-400 font-bold truncate mt-2 uppercase tracking-tighter">
                    {t("包含云算力 {{value}}E", { value: (statistics.totalCloudPower24h || 0).toFixed(2) })}
                  </div>
                )}
                {/* <div className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter flex items-center justify-between gap-2">
                  <span className="truncate">
                    {statistics.totalCloudPower24h != 0 && "剔除"}租赁算力{" "}
                    {(statistics.totalLeasedPower24h || 0).toFixed(2)}E
                  </span>
                </div> */}
              </div>
              <Tooltip
                title={
                  <div className="text-xs">
                    <div>
                      {t("平均有效率(含仓库)：{{value}}%", {
                        value: (statistics.averageEfficiency || 0).toFixed(2),
                      })}
                    </div>
                    <div>
                      {t("净有效率(含仓库)：{{value}}%", {
                        value: (statistics.averageForecastEfficiency || 0).toFixed(2),
                      })}
                    </div>
                  </div>
                }
              >
                <button
                  type="button"
                  aria-label={t("含仓库")}
                  className="absolute top-1/2 right-3 inline-flex items-center px-2 py-0.5 rounded-full border border-amber-300 bg-amber-50 text-amber-600 text-[10px] font-bold cursor-pointer hover:bg-amber-100 hover:text-amber-700 transition-colors"
                  style={{ transform: "translateY(calc(-50% + 15px))" }}
                >
                  <Warehouse className="w-3 h-3 shrink-0" />
                </button>
              </Tooltip>
              {/* <Tooltip title="不含租赁算力、仓库算力、待撤场算力">
                <div className="absolute bottom-3 right-5 w-3.5 h-3.5 rounded-full border border-slate-300 text-slate-400 flex items-center justify-center text-[9px] font-bold cursor-pointer hover:bg-slate-100 hover:text-slate-600 transition-colors">
                  !
                </div>
              </Tooltip> */}
            </div>

            <div className="flex-1 basis-0 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between hover:border-slate-300 hover:shadow-sm transition-all h-28">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-slate-50 rounded-xl shrink-0 shadow-inner">
                  <BarChart3 className="text-blue-500 w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] font-black text-slate-400 uppercase tracking-tighter truncate">
                    {t("总理论算力")}
                  </div>
                  <div className="flex items-baseline gap-0.5 leading-none mt-1.5">
                    <span className="text-2xl font-black text-slate-800 tracking-tighter">
                      {(statistics.totalTheoreticalPower || 0).toFixed(2)}
                    </span>
                    <span className="text-[11px] font-bold text-slate-400 ml-1.5 uppercase">E</span>
                  </div>

                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter flex items-center justify-between gap-2">
                    <span className="truncate">
                      {t("24H总算力 {{value}}E", {
                        value: formatSettlementAmount((statistics.totalPower24h || 0).toFixed(2)),
                      })}
                    </span>
                    {/* <span className="truncate">租赁算力 {(statistics.totalLeasedPower24h || 0).toFixed(2)}E</span> */}
                  </div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter flex items-center justify-between gap-2">
                    <span className="truncate">
                      {t("租赁算力 {{value}}", { value: (statistics.totalLeasedPower24h || 0).toFixed(2) })}E
                      {/* {t("{{value}}租赁算力{{value2}} {{value3}}E", {
                        value: statistics.totalCloudPower24h != 0 && t("剔除"),
                        value2: " ",
                        value3: (statistics.totalLeasedPower24h || 0).toFixed(2),
                      })} */}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex-1 basis-0 bg-white border border-slate-200 rounded-2xl p-5 flex items-center gap-4 hover:border-slate-300 hover:shadow-sm transition-all h-28">
              <div className="p-3 bg-slate-50 rounded-xl shrink-0 shadow-inner">
                <TrendingUp className="text-amber-500 w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-black text-slate-400 uppercase tracking-tighter truncate">
                  {t("24H 产出")}
                </div>
                <div className="flex items-baseline gap-0.5 leading-none mt-1.5">
                  <span className="text-2xl font-black text-slate-900 tracking-tighter">
                    {formatSettlementAmount((statistics.totalBtcOutput || 0).toFixed(4))}
                  </span>
                  <span className="text-[11px] font-bold text-slate-400 ml-1.5 uppercase">BTC</span>
                </div>
                <div className="text-[10px] text-slate-400 font-bold truncate mt-2 uppercase tracking-tighter">
                  {/* 24H总算力 {(statistics.totalPower24h || 0).toFixed(2)}E */}
                </div>
              </div>
            </div>
            <div className="flex-1 basis-0 bg-white border border-slate-200 rounded-2xl p-5 flex items-center gap-4 hover:border-slate-300 hover:shadow-sm transition-all h-28">
              <div className="p-3 bg-slate-50 rounded-xl shrink-0 shadow-inner">
                <Database className="text-rose-500 w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-black text-slate-400 uppercase tracking-tighter truncate">
                  {t("托管设备")}
                </div>
                <div className="flex items-baseline gap-0.5 leading-none mt-1.5">
                  <span className="text-2xl font-black text-slate-900 tracking-tighter">
                    {(statistics.totalMachines || 0).toLocaleString()}
                  </span>
                  <span className="text-[11px] font-bold text-slate-400 ml-1.5 uppercase">{t("台")}</span>
                </div>
                <div className="text-[10px] text-slate-400 font-bold truncate mt-2 uppercase tracking-tighter">
                  <Tooltip
                    title={
                      statistics.totalFailureRate != null && (
                        <>
                          <div>
                            {t("总故障率")} {statistics.totalFailureRate.toFixed(2)}%
                          </div>
                          <div>
                            {t("待修率")} {statistics.totalPendingRepairRate.toFixed(2)}%
                          </div>
                          <div>
                            {t("在架有效率")} {statistics.totalOnlineRatio.toFixed(2)}%
                          </div>
                        </>
                      )
                    }
                  >
                    <span>
                      {t("总故障数 {{value}}", {
                        value: (statistics.totalFailures24h || 0).toLocaleString(),
                      })}
                      {statistics.totalFailureRate != null &&
                        " · " + statistics.totalFailureRate.toFixed(2) + "%"}
                    </span>
                  </Tooltip>
                </div>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl flex items-stretch shadow-sm overflow-hidden h-28 basis-0 grow-[2]">
              <div className="bg-[#0f172a] px-5 flex flex-col justify-center border-r border-slate-800 shrink-0 min-w-[100px]">
                <div className="flex items-center gap-1.5 text-rose-500 text-[10px] font-black uppercase tracking-tighter mb-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> {t("影响分析")}
                </div>
                <div className="text-2xl font-black text-white leading-none">
                  {(statistics.totalPowerImpact || 0).toFixed(2)}
                  <span className="text-[11px] text-slate-500 ml-1 font-normal uppercase">E</span>
                </div>
                <div className="text-[11px] font-bold text-rose-500 mt-2 leading-none">
                  {(statistics.totalImpactOutput || 0).toFixed(4)} BTC
                </div>
              </div>
              <div className="flex-1 flex flex-col justify-center px-2 py-1 gap-1">
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-bold text-slate-500 w-14 truncate shrink-0">
                    {t("限电影响")}
                  </span>
                  <div className="flex-1 h-1 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-rose-500 rounded-full"
                      style={{
                        width:
                          (statistics.totalLimitImpactPower / statistics.totalPowerImpact || 0) * 100 + "%",
                      }}
                    />
                  </div>
                  <div className="shrink-0 text-right min-w-[50px]">
                    <span className="text-[11px] font-black text-slate-900">
                      {(statistics.totalLimitImpactPower || 0).toFixed(2)}
                    </span>
                    <span className="text-[8px] text-slate-400 ml-0.5 font-bold uppercase">E</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 ">
                  <span className="text-[10px] font-bold text-slate-500 w-14 truncate shrink-0">
                    {t("低功耗")}
                  </span>
                  <div className="flex-1 h-1 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full"
                      style={{
                        width:
                          (statistics.totalLowPowerImpactPower / statistics.totalPowerImpact || 0) * 100 +
                          "%",
                      }}
                    />
                  </div>
                  <div className="shrink-0 text-right min-w-[50px]">
                    <span className="text-[11px] font-black text-slate-900">
                      {(statistics.totalLowPowerImpactPower || 0).toFixed(2)}
                    </span>
                    <span className="text-[8px] text-slate-400 ml-0.5 font-bold uppercase">E</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-bold text-slate-500 w-14 truncate shrink-0">
                    {t("撤场影响")}
                  </span>
                  <div className="flex-1 h-1 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full"
                      style={{
                        width:
                          (statistics.totalWithdrawImpactPower / statistics.totalPowerImpact || 0) * 100 +
                          "%",
                      }}
                    />
                  </div>
                  <div className="shrink-0 text-right min-w-[50px]">
                    <span className="text-[11px] font-black text-slate-900">
                      {(statistics.totalWithdrawImpactPower || 0).toFixed(2)}
                    </span>
                    <span className="text-[8px] text-slate-400 ml-0.5 font-bold uppercase">E</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-bold text-slate-500 w-14 truncate shrink-0">
                    {t("其他")}
                  </span>
                  <div className="flex-1 h-1 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-300 rounded-full"
                      style={{
                        width:
                          100 -
                          (statistics.totalLimitImpactPower / statistics.totalPowerImpact || 0) * 100 -
                          (statistics.totalLowPowerImpactPower / statistics.totalPowerImpact || 0) * 100 -
                          (statistics.totalWithdrawImpactPower / statistics.totalPowerImpact || 0) * 100 +
                          "%",
                      }}
                    />
                  </div>
                  <div className="shrink-0 text-right min-w-[50px]">
                    <span className="text-[11px] font-black text-slate-900">
                      {(
                        statistics.totalPowerImpact -
                          statistics.totalWithdrawImpactPower -
                          statistics.totalLimitImpactPower -
                          statistics.totalLowPowerImpactPower || 0
                      ).toFixed(2)}
                    </span>
                    <span className="text-[8px] text-slate-400 ml-0.5 font-bold uppercase">E</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div
          ref={tableRef}
          className={`mb-6 rounded-lg bg-white p-6 shadow-sm transition-all duration-300 ${isTableFixed ? "sticky top-0 z-10" : ""}`}
        >
          <div className="mb-6 flex items-center justify-between">
            <span>
              <Switch size="small" checked={showCollectionOnly} onChange={setShowCollectionOnly} />
              {"  "}
              <span style={{ marginRight: "10px" }}>{t("我的自选")}</span>
            </span>

            <div style={{ color: "#000" }}>
              <Select
                mode="multiple"
                size={"middle"}
                placeholder={t("选择场地")}
                // className="w-80"
                style={{ minWidth: "300px", marginRight: "15px" }}
                options={siteOptions}
                onChange={handleSitesChange}
                maxTagCount={3}
              />

              <Button
                type="primary"
                size="small"
                icon={<DownloadOutlined />}
                onClick={exportToCSV}
                className="!rounded-button"
              >
                {t("导出报表")}
              </Button>
            </div>
          </div>
          {shares.failed && <ShareError retry={shares.retry} />}
          <Table
            components={{ header: { cell: ResizableHeaderCell } }}
            columns={columnsToRender}
            dataSource={filteredData}
            scroll={{ x: 1500 }}
            loading={loading}
            // sticky={true}
            pagination={{
              position: ["bottomCenter"],
              showSizeChanger: true,
              pageSizeOptions: ["10", "20", "30", "50"],
              defaultPageSize: 10,
              showTotal: (total) => t("共 {{total}} 条", { total: total }),
              total: filteredData?.length,
              onChange: () => {
                const tableBody = document.querySelector(".ant-table-body");
                if (tableBody) {
                  tableBody.scrollTop = 0;
                }
              },
            }}
            // pagination={{
            //   pageSize: pageSize, // 使用动态 pageSize
            //   showSizeChanger: true,
            //   pageSizeOptions: ["20", "30", "50"],
            //   onShowSizeChange: (size) => {
            //     setPageSize(size); // 更新 pageSize 状态
            //   },
            //   showQuickJumper: true,
            //   showTotal: (total) => `共 ${total} 条`,
            // }}
            className="custom-table"
          />
        </div>
      </div>
      <style>{`
        .ant-table-wrapper {
          height: 100%;
          overflow: auto;
        }

        .ant-table {
          height: 100%;
        }

        .custom-table .ant-table-thead > tr > th {
          background-color: rgba(250, 250, 252, 1);
          font-weight: 600;
        }

     
        .line-clamp-2 {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
      `}</style>
    </div>
  );
};
export default App;
