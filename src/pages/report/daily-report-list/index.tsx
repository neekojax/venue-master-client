import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { DownloadOutlined, EnvironmentOutlined } from "@ant-design/icons";
import { Button, DatePicker, message, Progress, Segmented, Table, Tag } from "antd";
import type { RangePickerProps } from "antd/es/date-picker";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import isSameOrAfter from "dayjs/plugin/isSameOrAfter";
import isSameOrBefore from "dayjs/plugin/isSameOrBefore";
import * as XLSX from "xlsx";
import ShareCell, { ShareError } from "@/components/reconciliation/ShareCell";
import { getDateRange, useReconciliation } from "@/components/reconciliation/useReconciliation";
import { useSelector, useSettingsStore } from "@/stores";
import { formatSettlementAmount } from "@/utils/format";

import "./index.css";

import { runAsPoll } from "@/helper/auditAction";
import { t as i18nT } from "@/locales";
import {
  fetchAllDailyStatTask,
  fetchAllDailyStatTaskResult,
  submitAllDailyStatTask,
} from "@/pages/report/api.tsx";
import { rackHashrate } from "@/pages/report/machine-rates";

dayjs.extend(isSameOrAfter);
dayjs.extend(isSameOrBefore);

const { RangePicker } = DatePicker;
interface SubAccountStat {
  pool_name: string;
  btcOutput24h: number;
  theoreticalPower: number;
  power24h: number;
  impactMachine: number;
  rateMachines?: number;
  onRackHashRate?: number;
  effectiveRate24h: number;
  totalMachines: number;
  totalFailures: number;
  totalFailuresRate: number;
  pendingRepairRate?: number;
  failures24h: number;
  shelved?: number;
  failureRate24h: number;
  impactRatio: number;
  limitImpactRate: number;
  highTemperatureRate: number;
  onlineRatio: number;
}
interface DataType {
  date: string;
  btcOutput24h: number;
  theoreticalPower: number;
  power24h: number;
  impactMachine: number;
  rateMachines?: number;
  onRackHashRate?: number;
  effectiveRate24h: number;
  totalMachines: number;
  totalFailures: number;
  totalFailuresRate: number;
  pendingRepairRate?: number;
  failures24h: number;
  shelved: number;
  failureRate24h: number;
  impactRatio: number;
  limitImpactRate: number;
  highTemperatureRate: number;
  onlineRatio: number;
  subAccountStats: SubAccountStat[];
}

const metricGroups = {
  output: ["btcOutput24h", "theoreticalPower", "power24h", "effectiveRate24h", "onlineRatio"],
  machines: [
    "totalMachines",
    "totalFailures",
    "totalFailuresRate",
    "pendingRepairRate",
    "failures24h",
    "shelved",
    "failureRate24h",
  ],
  impact: ["impactRatio", "limitImpactRate", "highTemperatureRate"],
} satisfies Record<string, (keyof SubAccountStat)[]>;

type MetricView = keyof typeof metricGroups | "all";

function visibleColumns<Row>(columns: ColumnsType<Row>, view: MetricView) {
  if (view === "all") return columns;
  const metrics: readonly string[] = metricGroups[view];
  return columns.filter(({ key }) => key === "date" || key === "pool_name" || metrics.includes(String(key)));
}

interface DailyStatTaskPayload {
  taskId: string;
  status: "pending" | "running" | "success" | "failed";
  progress: number;
  totalDays: number;
  resultCount: number;
  startDate: string;
  endDate: string;
  errorMessage: string;
}

const TASK_STATUS_TEXT: Record<DailyStatTaskPayload["status"], string> = {
  pending: i18nT("等待执行"),
  running: i18nT("执行中"),
  success: i18nT("执行成功"),
  failed: i18nT("执行失败"),
};

const TASK_STATUS_COLOR_MAP: Record<DailyStatTaskPayload["status"], string> = {
  pending: "default",
  running: "processing",
  success: "green",
  failed: "red",
};

const formatDailyRecords = (rawList: any[] = []): DataType[] =>
  rawList.map((venue: any) => ({
    date: venue.date || "",
    btcOutput24h: venue.btcOutput24h || 0,
    theoreticalPower: venue.theoreticalPower || 0,
    power24h: venue.power24h || 0,
    effectiveRate24h: venue.effectiveRate24h || 0,
    totalMachines: venue.totalMachines || 0,
    totalFailures: venue.totalFailures || 0,
    impactMachine: venue.impactMachine || 0,
    rateMachines: venue.rateMachines,
    onRackHashRate: venue.onRackHashRate,
    failures24h: venue.failures24h || 0,
    shelved: Number(venue.shelved ?? 0),
    failureRate24h: venue.failureRate24h || 0,
    impactRatio: venue.impactRatio || 0,
    onlineRatio: venue.onlineRatio || 0,
    limitImpactRate: venue.limitImpactRate || 0,
    highTemperatureRate: venue.highTemperatureRate || 0,
    subAccountStats: venue.subAccountStats || [],
    totalFailuresRate: venue.totalFailuresRate || 0,
    pendingRepairRate: venue.pendingRepairRate,
  }));

const App: React.FC = () => {
  const params = useParams<{ venueId: string; venueName: string }>();
  const venueId = params.venueId!;
  const venueName = params.venueName!;
  const [loading, setLoading] = useState(false); // 👈 加载状态
  const { poolType } = useSettingsStore(useSelector(["poolType"]));

  const [metricView, setMetricView] = useState<MetricView>("all");
  const [filteredData, setFilteredData] = useState<DataType[]>([]);
  const [pageSize, setPageSize] = useState(20);
  const [taskInfo, setTaskInfo] = useState<DailyStatTaskPayload | null>(null);
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);
  const pollTimerRef = useRef<number | null>(null);
  const requestSerialRef = useRef(0);

  const clearPollTimer = useCallback(() => {
    if (pollTimerRef.current != null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  // 子账户统计表格列配置
  const subAccountColumns: ColumnsType<SubAccountStat> = [
    { title: i18nT("矿池名称"), dataIndex: "pool_name", key: "pool_name", fixed: "left", width: 120 },
    {
      title: i18nT("24小时产出(BTC)"),
      dataIndex: "btcOutput24h",
      key: "btcOutput24h",
      width: 165,
      align: "right",
      render: (value) => value.toFixed(8),
    },
    {
      title: i18nT("理论算力(P)"),
      dataIndex: "theoreticalPower",
      width: 120,
      key: "theoreticalPower",
      align: "right",
      render: (value) => value.toFixed(2),
    },
    {
      title: i18nT("24小时算力(P)"),
      dataIndex: "power24h",
      key: "power24h",
      width: 145,
      align: "right",
      render: (value) => value.toFixed(2),
    },
    {
      title: i18nT("24小时有效率"),
      dataIndex: "effectiveRate24h",
      key: "effectiveRate24h",
      className: "venue-daily-report__efficiency",
      width: 140,
      align: "right",
      render: (value) => `${value.toFixed(2)}%`,
    },
    {
      title: i18nT("在架有效率"),
      dataIndex: "onlineRatio",
      key: "onlineRatio",
      width: 140,
      align: "right",
      render: (value) => `${value.toFixed(2)}%`,
    },
    {
      title: i18nT("托管台数"),
      dataIndex: "totalMachines",
      key: "totalMachines",
      align: "right",
      width: 105,
    },
    {
      title: i18nT("总故障数"),
      dataIndex: "totalFailures",
      key: "totalFailures",
      align: "right",
      width: 120,
    },
    {
      title: i18nT("总故障率"),
      dataIndex: "totalFailuresRate",
      key: "totalFailuresRate",
      width: 120,
      align: "right",
      render: (value) => `${value.toFixed(2)}%`,
    },
    {
      title: i18nT("待修率"),
      dataIndex: "pendingRepairRate",
      key: "pendingRepairRate",
      align: "right",
      width: 110,
      render: (value?: number) => (value == null ? "—" : value.toFixed(2) + "%"),
    },
    {
      title: i18nT("24小时故障数"),
      dataIndex: "failures24h",
      key: "failures24h",
      width: 138,
      align: "right",
      render: (value) => value.toLocaleString(),
    },
    {
      title: i18nT("24小时上架数"),
      dataIndex: "shelved",
      key: "shelved",
      width: 138,
      align: "right",
      render: (value) => (value ?? 0).toLocaleString(),
    },
    {
      title: i18nT("24小时故障率"),
      dataIndex: "failureRate24h",
      key: "failureRate24h",
      width: 140,
      align: "right",
      render: (value) => `${value.toFixed(2)}%`,
    },
    {
      title: i18nT("影响占比"),
      dataIndex: "impactRatio",
      key: "impactRatio",
      width: 120,
      align: "right",
      render: (value) => `${value.toFixed(2)}%`,
    },
    {
      title: i18nT("限电影响"),
      dataIndex: "limitImpactRate",
      key: "limitImpactRate",
      width: 140,
      align: "right",
      render: (value) => `${value.toFixed(2)}%`,
    },
    {
      title: i18nT("高温影响"),
      dataIndex: "highTemperatureRate",
      key: "highTemperatureRate",
      width: 140,
      align: "right",
      render: (value: number) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.highTemperatureRate - b.highTemperatureRate,
    },
  ];

  const { sites, failed, retry } = useReconciliation({
    ...getDateRange(filteredData.map((r) => r.date)),
    venueId,
  });
  const shares = sites?.get(venueId);
  const columns: ColumnsType<DataType> = [
    { title: i18nT("日期"), dataIndex: "date", key: "date", fixed: "left", width: 120 },
    {
      title: i18nT("24小时产出(BTC)"),
      dataIndex: "btcOutput24h",
      key: "btcOutput24h",
      width: shares ? 198 : 165,
      align: "right",
      render: (value: number, record) => (
        <ShareCell
          key={poolType + venueId + record.date}
          data={shares?.days.get(record.date)}
          metric="profit_btc"
        >
          {formatSettlementAmount(value.toFixed(8))}
        </ShareCell>
      ),
      sorter: (a, b) => a.btcOutput24h - b.btcOutput24h,
    },
    {
      title: i18nT("理论算力(P)"),
      dataIndex: "theoreticalPower",
      key: "theoreticalPower",
      width: 125,
      align: "right",
      render: (value: number) => value.toFixed(2),
      sorter: (a, b) => a.theoreticalPower - b.theoreticalPower,
    },
    {
      title: i18nT("24小时算力(P)"),
      dataIndex: "power24h",
      key: "power24h",
      width: shares ? 198 : 145,
      align: "right",
      render: (value: number, record) => (
        <ShareCell
          key={poolType + venueId + record.date}
          data={shares?.days.get(record.date)}
          metric="hashrate_ths"
        >
          {formatSettlementAmount(value.toFixed(2))}
        </ShareCell>
      ),
      sorter: (a, b) => a.power24h - b.power24h,
    },
    {
      title: i18nT("24小时有效率"),
      dataIndex: "effectiveRate24h",
      key: "effectiveRate24h",
      className: "venue-daily-report__efficiency",
      width: 140,
      align: "right",
      render: (value: number) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.effectiveRate24h - b.effectiveRate24h,
    },
    {
      title: i18nT("在架有效率"),
      dataIndex: "onlineRatio",
      key: "onlineRatio",
      width: 140,
      align: "right",
      render: (value) => `${value.toFixed(2)}%`,
    },
    {
      title: i18nT("托管台数"),
      dataIndex: "totalMachines",
      key: "totalMachines",
      width: 105,
      align: "right",
      render: (value: number) => value.toLocaleString(),
      sorter: (a, b) => a.totalMachines - b.totalMachines,
    },
    {
      title: i18nT("总故障台数"),
      dataIndex: "totalFailures",
      key: "totalFailures",
      width: 120,
      align: "right",
      render: (value: number) => value.toLocaleString(),
      sorter: (a, b) => a.totalFailures - b.totalFailures,
    },
    {
      title: i18nT("总故障率"),
      key: "totalFailuresRate",
      width: 120,
      align: "right",
      render: (_, record) => {
        return <span>{record.totalFailuresRate.toFixed(2)}%</span>;
      },
      sorter: (a, b) => a.totalFailuresRate - b.totalFailuresRate,
    },
    {
      title: i18nT("待修率"),
      dataIndex: "pendingRepairRate",
      key: "pendingRepairRate",
      align: "right",
      width: 110,
      render: (value?: number) => (value == null ? "—" : value.toFixed(2) + "%"),
    },
    {
      title: i18nT("24小时故障数"),
      dataIndex: "failures24h",
      key: "failures24h",
      width: 138,
      align: "right",
      render: (value: number) => value.toLocaleString(),
      sorter: (a, b) => a.failures24h - b.failures24h,
    },
    {
      title: i18nT("24小时上架数"),
      dataIndex: "shelved",
      key: "shelved",
      width: 138,
      align: "right",
      render: (value: number) => value.toLocaleString(),
    },
    {
      title: i18nT("24小时故障率"),
      dataIndex: "failureRate24h",
      key: "failureRate24h",
      width: 138,
      align: "right",
      render: (value: number) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.failureRate24h - b.failureRate24h,
    },
    {
      title: i18nT("影响占比"),
      dataIndex: "impactRatio",
      key: "impactRatio",
      width: 105,
      align: "right",
      render: (value: number) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.impactRatio - b.impactRatio,
    },
    {
      title: i18nT("限电影响"),
      dataIndex: "limitImpactRate",
      key: "limitImpactRate",
      width: 140,
      align: "right",
      render: (value: number) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.limitImpactRate - b.limitImpactRate,
    },
    {
      title: i18nT("高温影响"),
      dataIndex: "highTemperatureRate",
      key: "highTemperatureRate",
      width: 140,
      align: "right",
      render: (value: number) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.highTemperatureRate - b.highTemperatureRate,
    },
  ];

  const reportColumns = visibleColumns(columns, metricView);
  const detailColumns = visibleColumns(subAccountColumns, metricView);

  // 日期筛选
  // 先定义日期范围 state，默认为最近1个月
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>([
    dayjs().subtract(1, "months"),
    dayjs(),
  ]);

  const fetchTaskResult = useCallback(
    async (taskId: string, requestSerial: number) => {
      const result = await fetchAllDailyStatTaskResult(poolType, taskId);

      if (requestSerial !== requestSerialRef.current) {
        return;
      }

      setFilteredData(formatDailyRecords(result?.data));
    },
    [poolType],
  );

  const pollTaskStatus = useCallback(
    async (taskId: string, requestSerial: number) => {
      try {
        const response = await runAsPoll(() => fetchAllDailyStatTask(poolType, taskId));

        if (requestSerial !== requestSerialRef.current) {
          return;
        }

        const task = response?.data as DailyStatTaskPayload | undefined;
        if (!task) {
          throw new Error(i18nT("任务状态返回为空"));
        }

        setTaskInfo(task);

        if (task.status === "success") {
          await fetchTaskResult(taskId, requestSerial);
          if (requestSerial === requestSerialRef.current) setLoading(false);
          return;
        }

        if (task.status === "failed") {
          throw new Error(task.errorMessage || i18nT("日报任务执行失败"));
        }

        pollTimerRef.current = window.setTimeout(() => {
          pollTaskStatus(taskId, requestSerial);
        }, 2000);
      } catch (error: any) {
        if (requestSerial !== requestSerialRef.current) {
          return;
        }
        setLoading(false);
        message.error(error.message || i18nT("获取日报任务状态失败"));
      }
    },
    [fetchTaskResult, poolType],
  );

  const fetchReportData = useCallback(async () => {
    if (!dateRange) {
      setLoading(false);
      setIsSubmittingTask(false);
      setTaskInfo(null);
      setFilteredData([]);
      return;
    }

    requestSerialRef.current += 1;
    const requestSerial = requestSerialRef.current;
    clearPollTimer();
    setIsSubmittingTask(true);
    setLoading(true);
    setFilteredData([]);
    setTaskInfo(null);

    try {
      const submitResult = await submitAllDailyStatTask(
        poolType,
        Number(venueId),
        dateRange[0].format("YYYY-MM-DD"),
        dateRange[1].format("YYYY-MM-DD"),
      );

      if (requestSerial !== requestSerialRef.current) {
        return;
      }

      const task = submitResult?.data?.task as DailyStatTaskPayload | undefined;
      if (!task?.taskId) {
        throw new Error(i18nT("日报任务提交失败"));
      }

      setIsSubmittingTask(false);
      setTaskInfo(task);

      if (task.status === "success") {
        await fetchTaskResult(task.taskId, requestSerial);
        if (requestSerial === requestSerialRef.current) setLoading(false);
        return;
      }

      if (task.status === "failed") {
        throw new Error(task.errorMessage || i18nT("日报任务执行失败"));
      }

      pollTimerRef.current = window.setTimeout(() => {
        pollTaskStatus(task.taskId, requestSerial);
      }, 2000);
    } catch (error) {
      if (requestSerial !== requestSerialRef.current) return;
      setIsSubmittingTask(false);
      message.error((error as Error).message || i18nT("获取日报数据失败"));
      setTaskInfo(null);
      setFilteredData([]);
      clearPollTimer();
      setLoading(false);
    }
  }, [clearPollTimer, dateRange, fetchTaskResult, pollTaskStatus, poolType, venueId]);

  // 拉取数据
  useEffect(() => {
    void fetchReportData();
    return () => {
      requestSerialRef.current += 1;
      clearPollTimer();
    };
  }, [clearPollTimer, fetchReportData]);

  const onDateChange: RangePickerProps["onChange"] = (dates) => {
    setDateRange(dates as [dayjs.Dayjs, dayjs.Dayjs] | null);
  };

  // 新增：重置按钮处理
  const handleReset = () => {
    const defaultStart = dayjs().subtract(1, "months");
    const defaultEnd = dayjs();
    clearPollTimer();
    setIsSubmittingTask(false);
    setDateRange([defaultStart, defaultEnd]);
    setTaskInfo(null);
    setFilteredData([]); // 立即清空，触发表格重新渲染，随后 useEffect 会重新拉取
  };

  const visibleTaskInfo = taskInfo;
  const shouldShowTaskPanel =
    isSubmittingTask ||
    visibleTaskInfo?.status === "pending" ||
    visibleTaskInfo?.status === "running" ||
    visibleTaskInfo?.status === "failed";
  const progressPercent = visibleTaskInfo
    ? Math.min(
        100,
        Math.max(
          0,
          visibleTaskInfo.totalDays > 0 ? (visibleTaskInfo.progress / visibleTaskInfo.totalDays) * 100 : 0,
        ),
      )
    : 0;

  // 导出 Excel
  const exportToCSV = () => {
    if (!filteredData.length) return;

    // 定义中文列名映射
    const mainDataHeaders = {
      date: i18nT("日期"),
      btcOutput24h: i18nT("24小时产出(BTC)"),
      theoreticalPower: i18nT("理论算力(P)"),
      power24h: i18nT("24小时算力(P)"),
      impactMachine: i18nT("在架算力(P)"),
      effectiveRate24h: i18nT("24小时有效率"),
      totalMachines: i18nT("托管台数"),
      onlineRatio: i18nT("在架有效率"),
      totalFailures: i18nT("总故障数"),
      totalFailuresRate: i18nT("总故障率"),
      pendingRepairRate: i18nT("待修率"),
      failures24h: i18nT("24小时故障数"),
      shelved: i18nT("24小时上架数"),
      failureRate24h: i18nT("24小时故障率"),
      impactRatio: i18nT("影响占比"),
      limitImpactRate: i18nT("限电影响"),
      highTemperatureRate: i18nT("高温影响"),
    };

    const subAccountHeaders = {
      date: i18nT("日期"),
      pool_name: i18nT("矿池名称"),
      btcOutput24h: i18nT("24小时产出(BTC)"),
      theoreticalPower: i18nT("理论算力(P)"),
      power24h: i18nT("24小时算力(P)"),
      impactMachine: i18nT("在架算力(P)"),
      effectiveRate24h: i18nT("24小时有效率"),
      totalMachines: i18nT("托管台数"),
      onlineRatio: i18nT("在架有效率"),
      totalFailures: i18nT("总故障数"),
      totalFailuresRate: i18nT("总故障率"),
      pendingRepairRate: i18nT("待修率"),
      failures24h: i18nT("24小时故障数"),
      shelved: i18nT("24小时上架数"),
      failureRate24h: i18nT("24小时故障率"),
      impactRatio: i18nT("影响占比"),
      limitImpactRate: i18nT("限电影响"),
      highTemperatureRate: i18nT("高温影响"),
    };

    // 准备主数据（排除subAccountStats字段并转换为中文列名）
    const mainData = filteredData.map(({ subAccountStats, ...rest }) => {
      // console.log("subAccountStats", subAccountStats.length);
      const translatedData: any = {};

      Object.keys(rest).forEach((key) => {
        if (key === "rateMachines" || key === "onRackHashRate") return;
        const chineseKey = mainDataHeaders[key as keyof typeof mainDataHeaders] || key;
        let value = null;

        value = key === "impactMachine" ? rackHashrate(rest).toFixed(2) : (rest as any)[key];

        // 为包含rate、Rate、ratio、Ratio的字段添加百分号
        if (key.toLowerCase().includes("rate") || key.toLowerCase().includes("ratio")) {
          value = typeof value === "number" ? `${value.toFixed(2)}%` : value;
        }
        // console.log("key", key, "values", value);

        translatedData[chineseKey] = value;
      });
      // console.log("translatedData", translatedData);
      return translatedData;
    });

    // 准备子账户数据（展开所有子账户数据并添加日期信息，转换为中文列名）
    const subAccountData: any[] = [];
    filteredData.forEach((item) => {
      item.subAccountStats.forEach((subAccount) => {
        const translatedSubAccount: any = {};
        // 添加日期
        translatedSubAccount[subAccountHeaders.date] = item.date;
        // 转换其他字段
        Object.keys(subAccount).forEach((key) => {
          if (key === "rateMachines" || key === "onRackHashRate") return;
          const chineseKey = subAccountHeaders[key as keyof typeof subAccountHeaders] || key;
          // let value = (subAccount as any)[key];

          let value = null;

          value = key === "impactMachine" ? rackHashrate(subAccount).toFixed(2) : (subAccount as any)[key];

          // 为包含rate、Rate、ratio、Ratio的字段添加百分号
          // console.log("key.toLowerCase()", key.toLowerCase());
          if (key.toLowerCase().includes("rate") || key.toLowerCase().includes("ratio")) {
            value = typeof value === "number" ? `${value.toFixed(2)}%` : value;
          }
          translatedSubAccount[chineseKey] = value;
        });
        subAccountData.push(translatedSubAccount);
      });
    });

    // 创建工作簿
    const workbook = XLSX.utils.book_new();

    // 设置样式函数
    const setWorksheetStyle = (worksheet: any, headers: string[]) => {
      // 设置列宽
      const colWidths = headers.map(() => ({ wch: 15 })); // 统一设置列宽为15字符
      worksheet["!cols"] = colWidths;

      // 获取工作表范围
      const range = XLSX.utils.decode_range(worksheet["!ref"] || "A1");

      // 设置表头样式
      for (let col = 0; col <= range.e.c; col++) {
        const cellAddress = XLSX.utils.encode_cell({ r: 0, c: col });
        if (!worksheet[cellAddress]) {
          worksheet[cellAddress] = { v: "", t: "s" };
        }

        worksheet[cellAddress].s = {
          font: {
            name: i18nT("微软雅黑"),
            sz: 12,
            bold: true,
            color: { rgb: "FFFFFF" },
          },
          fill: {
            fgColor: { rgb: "4472C4" },
          },
          alignment: {
            horizontal: "center",
            vertical: "center",
          },
          border: {
            top: { style: "thin", color: { rgb: "D4D4D4" } },
            bottom: { style: "thin", color: { rgb: "D4D4D4" } },
            left: { style: "thin", color: { rgb: "D4D4D4" } },
            right: { style: "thin", color: { rgb: "D4D4D4" } },
          },
        };
      }

      // 设置数据行样式
      for (let row = 1; row <= range.e.r; row++) {
        for (let col = 0; col <= range.e.c; col++) {
          const cellAddress = XLSX.utils.encode_cell({ r: row, c: col });
          if (!worksheet[cellAddress]) {
            worksheet[cellAddress] = { v: "", t: "s" };
          }

          worksheet[cellAddress].s = {
            font: {
              name: i18nT("微软雅黑"),
              sz: 10,
            },
            alignment: {
              horizontal: "left",
              vertical: "center",
            },
            border: {
              top: { style: "thin", color: { rgb: "E0E0E0" } },
              bottom: { style: "thin", color: { rgb: "E0E0E0" } },
              left: { style: "thin", color: { rgb: "E0E0E0" } },
              right: { style: "thin", color: { rgb: "E0E0E0" } },
            },
            fill: {
              fgColor: { rgb: row % 2 === 0 ? "F8F9FA" : "FFFFFF" },
            },
          };
        }
      }

      // 设置行高
      const rowHeights = [];
      rowHeights[0] = { hpt: 25 }; // 表头行高
      for (let i = 1; i <= range.e.r; i++) {
        rowHeights[i] = { hpt: 20 }; // 数据行高
      }
      worksheet["!rows"] = rowHeights;

      // 设置冻结窗格 - 固定表头
      worksheet["!freeze"] = { xSplit: 0, ySplit: 1, topLeftCell: "A2" } as any;
    };

    // 添加主数据sheet
    const mainWorksheet = XLSX.utils.json_to_sheet(mainData);
    const mainHeaderKeys = Object.keys(mainData[0] || {});
    setWorksheetStyle(mainWorksheet, mainHeaderKeys);
    // 工作表命名：当前场地名 + 日期时间（Excel 工作表名最多 31 字符，且不能包含 : \ / ? * [ ]）
    const ts = dayjs().format("YYYYMMDD_HHmm");
    const rawSheetName = `${venueName || i18nT("未命名场地")}-${ts}`;
    // 仅保留必须的转义（反斜杠与中括号），移除对 "/", "?", "*" 的不必要转义
    const safeSheetName = rawSheetName.replace("/[\\/:?*[]]/g", "-").slice(0, 31);
    XLSX.utils.book_append_sheet(workbook, mainWorksheet, safeSheetName);

    // 添加子账户数据sheet
    const subAccountWorksheet = XLSX.utils.json_to_sheet(subAccountData);
    const subAccountHeaderKeys = Object.keys(subAccountData[0] || {});
    setWorksheetStyle(subAccountWorksheet, subAccountHeaderKeys);
    XLSX.utils.book_append_sheet(workbook, subAccountWorksheet, i18nT("子账户详细数据"));

    // 导出文件
    XLSX.writeFile(workbook, safeSheetName + ".xlsx");
  };

  return (
    <div className="venue-daily-report min-w-0">
      <header className="mb-3.5 flex flex-wrap items-center gap-x-4 gap-y-1">
        <h1 className="m-0 text-xl font-semibold leading-[30px] text-slate-800">{i18nT("场地日报")}</h1>
        <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-slate-600">
          <EnvironmentOutlined />
          <span className="break-all">{venueName}</span>
        </span>
      </header>
      <div className="min-w-0 rounded-[10px] border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-b border-slate-200 px-4 py-4">
          <Segmented<MetricView>
            aria-label={i18nT("指标分组")}
            className="venue-daily-report__views"
            size="middle"
            value={metricView}
            onChange={setMetricView}
            options={[
              { value: "all", label: i18nT("全部指标") },
              { value: "output", label: i18nT("产出与算力") },
              { value: "machines", label: i18nT("设备与故障") },
              { value: "impact", label: i18nT("运行影响") },
            ]}
          />
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <RangePicker
              size="middle"
              className="w-[248px] max-w-full"
              value={dateRange}
              onChange={onDateChange}
              disabledDate={(current, { from }) => !!from && Math.abs(current.diff(from, "month", true)) > 2}
            />
            <Button size="middle" onClick={handleReset}>
              {i18nT("重置")}
            </Button>
            <Button
              size="middle"
              type="primary"
              icon={<DownloadOutlined />}
              onClick={exportToCSV}
              disabled={loading || !filteredData.length}
            >
              {i18nT("导出报表")}
            </Button>
          </div>
        </div>
        {shouldShowTaskPanel ? (
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5" role="status">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">{i18nT("日报生成状态")}</span>
              {visibleTaskInfo ? (
                <>
                  <Tag color={TASK_STATUS_COLOR_MAP[visibleTaskInfo.status]}>
                    {TASK_STATUS_TEXT[visibleTaskInfo.status]}
                  </Tag>
                  <span className="text-sm text-slate-600">
                    {i18nT("已处理 {{progress}}/{{totalDays}} 天", {
                      progress: visibleTaskInfo.progress,
                      totalDays: visibleTaskInfo.totalDays,
                    })}
                  </span>
                  {visibleTaskInfo.status !== "failed" ? (
                    <span className="text-sm text-slate-500">{i18nT("系统每 2 秒自动刷新一次状态")}</span>
                  ) : null}
                </>
              ) : (
                <>
                  <Tag color="processing">{i18nT("提交中")}</Tag>
                  <span className="text-sm text-slate-600">{i18nT("正在提交日报任务，请稍候...")}</span>
                </>
              )}
            </div>
            {visibleTaskInfo ? (
              <>
                <Progress
                  percent={Number(progressPercent.toFixed(0))}
                  status={visibleTaskInfo.status === "failed" ? "exception" : "active"}
                  strokeColor={visibleTaskInfo.status === "failed" ? "#dc2626" : "#1677ff"}
                  showInfo={false}
                />
                {visibleTaskInfo.errorMessage ? (
                  <div className="mt-2 text-sm text-rose-600">
                    {i18nT("错误信息：{{errorMessage}}", { errorMessage: visibleTaskInfo.errorMessage })}
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
        {failed && <ShareError retry={retry} />}
        <Table
          size="small"
          loading={loading}
          columns={reportColumns}
          dataSource={filteredData}
          scroll={{ x: reportColumns.reduce((width, col) => width + Number(col.width), 36) }}
          sticky={true}
          pagination={{
            pageSize,
            showSizeChanger: true,
            onShowSizeChange: (_, size) => setPageSize(size),
            showQuickJumper: true,
            showTotal: (total) => i18nT("共 {{total}} 条", { total: total }),
          }}
          rowKey="date"
          expandable={{
            fixed: "left",
            columnWidth: 36,
            showExpandColumn: filteredData.some((row) => row.subAccountStats.length > 0),
            expandedRowRender: (record) => (
              <div className="venue-daily-report__detail">
                <h4 className="mb-2 text-sm font-semibold text-slate-700">{i18nT("子账户统计详情")}</h4>
                <Table<SubAccountStat>
                  columns={detailColumns}
                  dataSource={record.subAccountStats}
                  pagination={false}
                  scroll={{ x: detailColumns.reduce((width, col) => width + Number(col.width), 0) }}
                  rowKey="pool_name"
                  size="small"
                />
              </div>
            ),
            rowExpandable: (record) => record.subAccountStats && record.subAccountStats.length > 0,
          }}
        />
      </div>
    </div>
  );
};

export default App;
