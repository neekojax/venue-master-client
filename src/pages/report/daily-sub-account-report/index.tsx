// 代码已包含 CSS：使用 TailwindCSS , 安装 TailwindCSS 后方可看到布局样式效果
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { DownloadOutlined } from "@ant-design/icons";
import { InfoCircleOutlined } from "@ant-design/icons";
import { Button, DatePicker, Select, Table, Tag, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import * as XLSX from "xlsx";
// @ts-ignore
import FormulaTooltip from "@/components/tooltip/FormulaTooltip";
// @ts-ignore
import FormulaYouxiaolvTooltip from "@/components/tooltip/FormulaYouxiaolvTooltip";
import DashboardCardsV2 from "./components/dashboardV2";
// import { ReportUpdateParam } from "@/pages/report/type.tsx";
// import DashboardCards from "./components/dashboard";
import { useSelector, useSettingsStore } from "@/stores";

import { t } from "@/locales";
import { AccountName } from "@/pages/mining/components/account-name";
import { TransferDirection } from "@/pages/mining/components/transfer-flow";
import { spanVenueRows, venueCell } from "@/pages/mining/components/transfer-rows";
import { fetchSubAccountDailyReport } from "@/pages/report/api.tsx";

const ownerName = (owner: number) => [t("自营"), t("客户"), t("合资"), t("转入")][owner] ?? "—";
interface DataType {
  transfer?: {
    transfer_ratio: number;
    related_accounts: string[];
    impactBase: number;
    missingSettlement: boolean;
    missingCapacity: boolean;
  };
  key: string;
  accountId: number;
  venue_id: number;
  venueRowSpan?: number;
  venueName: string;
  accountName: string;
  ownerType: number;
  btcOutput24h: number;
  theoreticalPower: number;
  masterPower24h?: number;
  backupPower24h?: number;
  power24h: number;
  effectiveRate24h: number;
  totalMachines: number;
  totalFailures: number;
  onlineMachines: number;
  impactMachine: number;
  onlineRatio: number;
  failures24h: number;
  failureRate24h: number;
  powerImpact: number;
  impactRatio: number;
  outputImpact: number;
  limitImpactRate: number;
  highTemperatureRate: number;
  events: string;
  onRackHashRate: number;
  outputEfficiency: number;
  forecastHashEfficiency: number;
}
function DailyTransfer({ row, accounts }: { row: DataType; accounts: Map<string, DataType> }) {
  const { transfer, venue_id: venueId, accountName } = row;
  if (!transfer?.related_accounts?.length) return null;

  const incoming = row.ownerType === 3;
  const names = transfer.related_accounts;
  // 日报的转出比例是合计。多笔转出只在当日各转入方都有明细时拆开显示。
  const peer = (name: string) => accounts.get(venueId + "-" + name);
  const details =
    !incoming && names.length > 1
      ? names.flatMap((name) => {
          const target = peer(name);
          if (
            target?.ownerType !== 3 ||
            target.transfer?.related_accounts.length !== 1 ||
            target.transfer.related_accounts[0] !== accountName
          )
            return [];
          return [{ name, id: target.accountId, ratio: target.transfer.transfer_ratio }];
        })
      : [];
  const flows =
    details.length === names.length
      ? details
      : [
          {
            name: names.join("、"),
            id: names.length === 1 ? peer(names[0])?.accountId : undefined,
            ratio: transfer.transfer_ratio,
          },
        ];

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {flows.map(({ name, id, ratio }) => (
        <TransferDirection
          key={name}
          incoming={incoming}
          venueId={venueId}
          peer={name}
          peerId={id}
          ratio={ratio}
          tooltip={
            <>
              <div>
                {incoming ? name : accountName} → {incoming ? accountName : name} · {ratio}%
              </div>
              <div className="text-xs">
                {t("影响基数")} {transfer.impactBase.toFixed(6)} EH/s
              </div>
            </>
          }
        />
      ))}
      {transfer.missingSettlement && (
        <Tag className="self-start" color="orange">
          {t("缺少结算")}
        </Tag>
      )}
      {transfer.missingCapacity && (
        <Tag className="self-start" color="orange">
          {t("缺少理论算力")}
        </Tag>
      )}
    </div>
  );
}

const App: React.FC = () => {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const [loading, setLoading] = useState(false);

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
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const formattedDate = yesterday.toISOString().split("T")[0]; // 格式化为 'YYYY-MM-DD'
  // const [dashboardData, setDashboardData] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | string[]>(formattedDate);
  const [selectedSites, setSelectedSites] = useState<string[]>([]);
  const handleSitesChange = (value: string[]) => {
    setSelectedSites(value);
  };
  const [statistics, setStatistics] = useState<any>({}); // 初始化为对象
  const [data, setData] = useState<DataType[]>([]); // 数据状态
  const accounts = React.useMemo(() => new Map(data.map((row) => [row.key, row])), [data]);
  const filteredData = React.useMemo(
    () =>
      data
        .filter((row) => !selectedSites.length || selectedSites.includes(row.accountName))
        .sort((a, b) => a.accountName.localeCompare(b.accountName)),
    [data, selectedSites],
  );
  const [siteOptions, setSiteOptions] = useState<{ value: string; label: string }[]>([]);
  const [pageSize, setPageSize] = useState(20);
  const [sort, setSort] = useState<{ key: string; order?: "ascend" | "descend" | null }>({
    key: "venueName",
    order: "ascend",
  });

  const showTransfers =
    poolType === "LN" && filteredData.some((row) => row.transfer?.related_accounts?.length);
  const baseColumns: ColumnsType<DataType> = [
    // {
    //   title: "场地编号",
    //   dataIndex: "siteId",
    //   key: "siteId",
    //   fixed: "left",
    //   width: 100,
    // },
    {
      title: t("场地名"),
      dataIndex: "venueName",
      key: "venueName",
      fixed: "left",
      width: 200,
      onCell: poolType === "LN" ? venueCell : undefined,
      render: (text: string, { venue_id }) => {
        const isSpecialVenue = text === "Arct-HF01-J XP-AR-US" || text === "ARCT Technologies-HF02-AR-US";
        return (
          <Tooltip title={text} placement="top" style={{ color: "white" }}>
            <div
              style={{
                width: "100%",
                overflow: "hidden",
                color: isSpecialVenue ? "red" : "#333", // 特殊场地字体颜色为红色
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontWeight: isSpecialVenue ? "bold" : "normal", // 加粗特殊场地
              }}
            >
              {isSpecialVenue && (
                <Tag color="red" style={{ marginLeft: 2 }}>
                  {t("补充")}
                </Tag>
              )}

              <Link to={`/venue/detail/${venue_id}`} className="text-blue-500 hover:underline">
                {text}
              </Link>
            </div>
          </Tooltip>
        );
      },
      sorter: (a, b) => a.venueName.localeCompare(b.venueName),
      defaultSortOrder: "ascend", // 默认升序
    },
    {
      title: t("账户名"),
      dataIndex: "accountName",
      key: "accountName",
      fixed: "left",
      width: showTransfers ? 356 : poolType === "LN" ? 210 : 170,
      className: showTransfers ? "!px-2" : undefined,
      render: (text, record) => {
        if (poolType === "LN") {
          return (
            <AccountName
              name={text}
              ownerType={record.ownerType}
              venueId={record.venue_id}
              accountId={record.accountId}
            >
              {record.transfer?.related_accounts?.length ? (
                <DailyTransfer row={record} accounts={accounts} />
              ) : null}
            </AccountName>
          );
        }
        const ownname = (
          <Tag color={["blue", "green", "orange", "cyan"][record.ownerType]}>
            {ownerName(record.ownerType)}
          </Tag>
        );
        // return { text, ownname };
        return (
          <>
            <Tooltip title={text} placement="topLeft">
              <span
                style={{
                  display: "inline-block",
                  minWidth: "80px",
                  maxWidth: "120px",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {text}
              </span>
            </Tooltip>
            &nbsp;&nbsp;{ownname}
          </>
        );
      },
    },
    {
      title: t("24小时产出(BTC)"),
      dataIndex: "btcOutput24h",
      key: "btcOutput24h",
      width: 165,
      align: "right",
      render: (value) => value.toFixed(8),
      sorter: (a, b) => a.btcOutput24h - b.btcOutput24h,
    },
    {
      title: t("产出效率(BTC/EH)"),
      dataIndex: "outputEfficiency",
      key: "outputEfficiency",
      width: 170,
      align: "right",
      render: (value) => `${value.toFixed(4)}`,
      sorter: (a, b) => a.outputEfficiency - b.outputEfficiency,
    },
    {
      title: t("理论算力(E)"),
      dataIndex: "theoreticalPower",
      key: "theoreticalPower",
      width: 125,
      align: "right",
      render: (value) => value.toFixed(6),
      sorter: (a, b) => a.theoreticalPower - b.theoreticalPower,
    },
    {
      title: t("24小时算力(E)"),
      dataIndex: "power24h",
      key: "power24h",
      width: 145,
      align: "right",
      render: (value) => value.toFixed(6),
      sorter: (a, b) => a.power24h - b.power24h,
    },
    {
      title: t("24小时有效率"),
      dataIndex: "effectiveRate24h",
      key: "effectiveRate24h",
      width: 140,
      align: "right",
      render: (value) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.effectiveRate24h - b.effectiveRate24h,
    },
    {
      title: t("托管台数"),
      dataIndex: "totalMachines",
      key: "totalMachines",
      width: 105,
      align: "right",
      render: (value) => value.toLocaleString(),
      sorter: (a, b) => a.totalMachines - b.totalMachines,
    },
    // {
    //   title: "在线数",
    //   dataIndex: "onlineMachines",
    //   key: "onlineMachines",
    //   width: 100,
    //   align: "right",
    // },
    {
      title: (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
          <span>{t("在架有效率")}</span>
          <FormulaTooltip />
        </div>
      ),
      dataIndex: "onlineRatio",
      key: "onlineRatio",
      width: 125,
      align: "right",
      render: (value: number, record) => (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
          <span>{value.toFixed(2)}%</span>
          <Tooltip
            // overlayInnerStyle={{ maxWidth: "none" }} // 🚀 不限制最大宽度
            styles={{ body: { maxWidth: "none", padding: 8 } }}
            placement="top"
            title={
              <div style={{ maxWidth: 250 }}>
                <div style={{ fontSize: "13px", lineHeight: 1.6 }}>
                  <div>
                    <b>{t("24小时算力：")}</b>
                    {record.power24h}
                  </div>
                  <div>
                    <b>{t("托管台数：")}</b>
                    {record.totalMachines}
                  </div>
                  <div>
                    <b>{t("理论算力：")}</b>
                    {record.theoreticalPower}
                  </div>
                  <div>
                    <b>{t("总故障数：")}</b>
                    {record.totalFailures}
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
        </div>
      ),
      // render: (val) => {
      //   // if (Number(record.onlineRatio) === 0) {
      //   //   return <span>0%</span>;
      //   // }
      //   // const total_gzl = ((val / record.onlineRatio) * 100).toFixed(2);
      //   return <span>{`${val}%`}</span>;
      // },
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
      title: t("总故障台数"),
      dataIndex: "totalFailures",
      key: "totalFailures",
      width: 120,
      align: "right",
      render: (text) => {
        return <span>{text}</span>;
      },
      // render: (text, record) => {
      //   const isEditing = hoveredRow === record.key;
      //   return isEditing ? (
      //     <Input
      //       size="small"
      //       style={{ padding: "0 5px", margin: 0, height: "22px" }}
      //       // onChange={(e) => save(record, e.target.value)}
      //       onPressEnter={(e) => save(record, e.target.value)}
      //       onBlur={(e) => save(record, e.target.value)}
      //       defaultValue={text}
      //     />
      //   ) : (
      //     <span>{text}</span>
      //   );
      // },
      // onCell: (record) => ({
      //   onMouseEnter: () => setHoveredRow(record.key),
      //   onMouseLeave: () => setHoveredRow(null),
      // }),
      // render: (value) => value.toLocaleString(),
      sorter: (a, b) => a.totalFailures - b.totalFailures,
    },
    {
      title: t("总故障率"),
      dataIndex: "totalFailures",
      key: "totalFailureRate",
      width: 100,
      align: "right",
      render: (val, record) => {
        if (Number(record.totalMachines) === 0) {
          return <span>0%</span>;
        }
        const total_gzl = ((val / record.totalMachines) * 100).toFixed(2);
        return <span>{`${total_gzl}%`}</span>;
      },
    },
    {
      title: t("24小时故障数"),
      dataIndex: "failures24h",
      key: "failures24h",
      width: 138,
      align: "right",
      render: (value) => value.toLocaleString(),
      sorter: (a, b) => a.failures24h - b.failures24h,
    },
    {
      title: t("24小时故障率"),
      dataIndex: "failureRate24h",
      key: "failureRate24h",
      width: 138,
      render: (value) => ({
        children: `${value.toFixed(2)}%`,
        props: {
          style: {
            color: value > 20 ? "#ff4d4f" : "inherit",
          },
        },
      }),
      sorter: (a, b) => a.failureRate24h - b.failureRate24h,
    },
    {
      title: t("影响算力(E)"),
      dataIndex: "powerImpact",
      key: "powerImpact",
      width: 130,
      align: "right",
      render: (value) => value.toFixed(6),
      sorter: (a, b) => a.powerImpact - b.powerImpact,
    },
    {
      title: t("影响占比"),
      dataIndex: "impactRatio",
      key: "impactRatio",
      width: 105,
      render: (value) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.impactRatio - b.impactRatio,
    },
    {
      title: t("影响产出(BTC)"),
      dataIndex: "outputImpact",
      key: "outputImpact",
      width: 145,
      align: "right",
      render: (value) => value.toFixed(8),
      sorter: (a, b) => a.outputImpact - b.outputImpact,
    },
    {
      title: t("限电影响"),
      dataIndex: "limitImpactRate",
      key: "limitImpactRate",
      width: 140,
      align: "right",
      // render: (value) => value.toFixed(8),
      render: (value) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.limitImpactRate - b.limitImpactRate,
    },
    {
      title: t("高温影响"),
      dataIndex: "highTemperatureRate",
      key: "highTemperatureRate",
      width: 140,
      align: "right",
      // render: (value) => value.toFixed(8),
      render: (value) => `${value.toFixed(2)}%`,
      sorter: (a, b) => a.highTemperatureRate - b.highTemperatureRate,
    },
    // {
    //   title: "限电算力",
    //   dataIndex: "limitImpactRate",
    //   key: "limitImpactRate",
    //   width: 140,
    //   align: "right",
    //   // render: (value) => value.toFixed(8),
    //   render: (value, record) => {
    //     const result = record.theoreticalPower * 1e6 * value / 100;
    //     return result.toFixed(2) + "TH/s";
    //     //`${value.toFixed(2)}%`,
    //   }
    // },
    // {
    //   title: "高温算力",
    //   dataIndex: "highTemperatureRate",
    //   key: "highTemperatureRate",
    //   width: 140,
    //   align: "right",
    //   // render: (value) => value.toFixed(8),
    //   render: (value, record) => {
    //     const result = record.theoreticalPower * 1e6 * value / 100;
    //     return result.toFixed(2) + "TH/s";
    //     //`${value.toFixed(2)}%`,
    //   }
    // },
    {
      title: t("事件描述"),
      dataIndex: "events",
      key: "events",
      width: 400,
      render: (text) => (
        <Tooltip title={text}>
          <div className="line-clamp-2">{text}</div>
        </Tooltip>
      ),
    },
  ];

  const columns: ColumnsType<DataType> = baseColumns.map((column) => {
    if (!("dataIndex" in column)) return column;
    const field = String(column.dataIndex);
    return {
      ...column,
      ...(poolType === "LN" && typeof column.sorter === "function"
        ? {
            sorter: true,
            defaultSortOrder: undefined,
            sortOrder: column.key === sort.key ? (sort.order ?? null) : null,
          }
        : {}),
      render: (value: unknown, row: DataType, index: number) => {
        const link = row.transfer;
        if (
          row.ownerType === 3 &&
          [
            "onlineRatio",
            "totalFailures",
            "failures24h",
            "failureRate24h",
            "limitImpactRate",
            "highTemperatureRate",
            "events",
          ].includes(field)
        )
          return "—";
        if (
          link &&
          ((link.missingSettlement && ["power24h", "btcOutput24h", "outputEfficiency"].includes(field)) ||
            ((link.missingCapacity || link.missingSettlement) &&
              [
                "powerImpact",
                "impactRatio",
                "outputImpact",
                "effectiveRate24h",
                "forecastHashEfficiency",
              ].includes(field)) ||
            (field === "impactRatio" && link.impactBase === 0))
        )
          return "—";
        const content = column.render ? column.render(value, row, index) : String(value);
        if (link && field === "power24h") {
          return (
            <Tooltip
              title={
                <>
                  <div>
                    {t("主矿池")} {row.masterPower24h?.toFixed(8) ?? "—"} EH/s
                  </div>
                  <div>
                    {t("备用矿池")} {row.backupPower24h?.toFixed(8) ?? "—"} EH/s
                  </div>
                </>
              }
            >
              <span className="border-b border-dashed border-teal-500">{content as React.ReactNode}</span>
            </Tooltip>
          );
        }
        if (row.ownerType === 3 && ["totalMachines", "theoreticalPower"].includes(field)) {
          return (
            <Tooltip title={t("借用值，不重复计入汇总")}>
              <span className="border-b border-dashed border-teal-500">{content as React.ReactNode}</span>
            </Tooltip>
          );
        }
        return content;
      },
    };
  });

  // 先按用户选择的列排序，再合并同一页内相邻的场地。避免表格二次排序错开合并单元格。
  const sortedColumn = baseColumns.find((column) => column.key === sort.key);
  const compare = sortedColumn && "sorter" in sortedColumn ? sortedColumn.sorter : undefined;
  const displayRows =
    poolType === "LN"
      ? spanVenueRows(
          sort.order && typeof compare === "function"
            ? [...filteredData].sort((a, b) => (sort.order === "descend" ? -1 : 1) * compare(a, b))
            : filteredData,
          pageSize,
        )
      : filteredData;

  useEffect(() => {
    setLoading(true);
    const fetchReportData = async () => {
      const dateToFetch = Array.isArray(selectedDate) ? selectedDate[0] : selectedDate; // formattedDate 是昨天的日期
      try {
        const reportData = await fetchSubAccountDailyReport(poolType, dateToFetch);

        // 检查 reportData 中的 data 属性是否有效
        if (reportData && reportData.data && reportData.data.dailyReportStatistics) {
          const dailyReportStatistics = reportData.data.dailyReportStatistics;
          const summary = reportData.data.summary;

          // 转换 dailyReportStatistics 为适合的格式
          const formattedData: DataType[] = Object.keys(dailyReportStatistics).map((key) => {
            const venue = dailyReportStatistics[key];
            // console.log(venue);
            return {
              key: key,
              venueName: venue.venue_name,
              venue_id: Number(key.split("-")[0]) || 0,
              accountId: Number(venue.account_id) || 0,
              accountName: venue.account_name,
              ownerType: Number(venue.owner_type),
              transfer: venue.transfer,
              masterPower24h: venue.masterPower24h,
              backupPower24h: venue.backupPower24h,
              btcOutput24h: venue.btcOutput24h || 0,
              theoreticalPower: venue.theoreticalPower || 0,
              power24h: venue.power24h || 0,
              effectiveRate24h: venue.effectiveRate24h || 0, // 转换为小数形式
              totalMachines: venue.totalMachines || 0,
              totalFailures: venue.totalFailures || 0,
              impactMachine: venue.impactMachine || 0,
              onlineMachines: venue.onlineMachines || 0,
              onlineRatio: venue.onlineRatio || 0,
              failures24h: venue.failures24h || 0,
              failureRate24h: venue.failureRate24h || 0,
              powerImpact: venue.powerImpact || 0,
              impactRatio: venue.impactRatio || 0, // 转换为小数形式
              outputImpact: venue.outputImpact || 0,
              limitImpactRate: venue.limitImpactRate || 0,
              highTemperatureRate: venue.highTemperatureRate || 0,
              onRackHashRate: venue.onRackHashRate || 0,
              forecastHashEfficiency: venue.forecastHashEfficiency || 0,
              // "限电影响": item.limitImpactRate,
              // "高温影响": item.highTemperatureRate,
              events: venue.events || "",
              outputEfficiency: venue.outputEfficiency || 0,
            };
          });

          // 更新状态
          setData(formattedData);

          // 动态生成场地选项
          // const options = formattedData.map((site) => ({
          //   value: site.venueName,
          //   label: site.venueName,
          // }));

          const accountOptions = formattedData.map((site) => ({
            value: site.accountName,
            label: site.accountName,
          }));
          // 过滤掉重复的场地选项
          const uniqueOptions = Array.from(
            new Map(accountOptions.map((item) => [item.value, item])).values(),
          );
          setSiteOptions(uniqueOptions);

          setStatistics(summary);
        } else {
          setSiteOptions([]);
          setData([]);
          setStatistics({});
          console.error("API 返回的 dailyReportStatistics 无效:", reportData);
        }
        setLoading(false);
      } catch (error) {
        setSiteOptions([]);
        setData([]);
        setStatistics({});
        setLoading(false);
        console.error("获取日报数据失败:", error);
      }
    };
    fetchReportData();
  }, [selectedDate, poolType]);

  // 导出数据为 CSV 的函数
  const exportToCSV = () => {
    const data = filteredData.map((item) => ({
      场地名: item.venueName,
      账户名: item.accountName,
      账户类型: ownerName(item.ownerType),
      ...(poolType === "LN"
        ? {
            关联子账户: item.transfer?.related_accounts.join("、") ?? "",
            转入或转出比例: item.transfer ? item.transfer.transfer_ratio + "%" : "",
            理论值来源: item.ownerType === 3 ? "借用（不计入合计）" : "",
            账单状态: item.transfer?.missingSettlement
              ? "缺少结算"
              : item.transfer?.missingCapacity
                ? "缺少理论算力"
                : "",
            "关联账户主矿池算力（E）": item.masterPower24h?.toFixed(8) ?? "—",
            "关联账户备用矿池算力（E）": item.backupPower24h?.toFixed(8) ?? "—",
          }
        : {}),
      "24小时产出（BTC）": item.transfer?.missingSettlement ? "—" : item.btcOutput24h.toFixed(8),
      "产出效率(BTC/EH)": item.transfer?.missingSettlement ? "—" : item.outputEfficiency.toFixed(4),
      "理论算力（E）": item.theoreticalPower.toFixed(6),
      "24小时算力（E）": item.transfer?.missingSettlement ? "—" : item.power24h.toFixed(8),
      "24小时有效率":
        item.transfer?.missingSettlement || item.transfer?.missingCapacity
          ? "—"
          : item.effectiveRate24h.toFixed(2) + "%",
      托管台数: item.totalMachines.toLocaleString(),
      在线数: item.ownerType === 3 ? "—" : item.onlineMachines.toLocaleString(),
      在线率: item.ownerType === 3 ? "—" : item.onlineRatio + "%",
      净有效率:
        item.transfer?.missingSettlement || item.transfer?.missingCapacity
          ? "—"
          : item.forecastHashEfficiency.toFixed(2) + "%",
      总故障台数: item.ownerType === 3 ? "—" : item.totalFailures.toLocaleString(),
      总故障率:
        item.ownerType === 3
          ? "—"
          : Number(item.totalFailures) > 0 && Number(item.totalMachines) > 0
            ? ((Number(item.totalFailures) / Number(item.totalMachines)) * 100).toFixed(2) + "%"
            : "0%",
      // 总故障率: ((item.totalFailures / item.totalMachines) * 100).toFixed(2) + "%",
      "24小时故障数": item.ownerType === 3 ? "—" : item.failures24h.toLocaleString(),
      "24小时故障率": item.ownerType === 3 ? "—" : item.failureRate24h.toFixed(2) + "%",
      "在架理论算力（E）": item.ownerType === 3 ? "—" : item.onRackHashRate.toFixed(8),
      "影响算力（E）":
        item.transfer?.missingSettlement || item.transfer?.missingCapacity
          ? "—"
          : item.powerImpact.toFixed(8),
      影响占比:
        item.transfer?.missingSettlement || item.transfer?.missingCapacity || item.transfer?.impactBase === 0
          ? "—"
          : item.impactRatio.toFixed(2) + "%",
      "影响产出（BTC）":
        item.transfer?.missingSettlement || item.transfer?.missingCapacity
          ? "—"
          : item.outputImpact.toFixed(8),
      限电影响: item.ownerType === 3 ? "—" : item.limitImpactRate + "%",
      高温影响: item.ownerType === 3 ? "—" : item.highTemperatureRate + "%",
      限电算力:
        item.ownerType === 3
          ? "—"
          : ((item.theoreticalPower * 1e6 * item.limitImpactRate) / 100).toFixed(2) + "Th/s", //record.theoreticalPower * 1e6 * value / 100
      高温算力:
        item.ownerType === 3
          ? "—"
          : ((item.theoreticalPower * 1e6 * item.highTemperatureRate) / 100).toFixed(2) + "Th/s", //item.highTemperatureRate,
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

    // 设置列宽
    const columnWidths = [
      // { wch: 10 }, // 场地编号
      { wch: 30 }, // 场地名
      { wch: 20 }, // 24小时产出（BTC）
      { wch: 20 }, // 理论算力（E）
      { wch: 20 }, // 24小时算力（E）
      { wch: 15 }, // 24小时有效率
      { wch: 15 }, // T-2日有效率
      { wch: 15 }, // T-3日有效率
      { wch: 15 }, // 托管台数
      { wch: 15 }, // 总故障台数
      { wch: 15 }, // 24小时故障数
      { wch: 15 }, // 24小时故障率
      { wch: 15 }, // T-2日故障率
      { wch: 15 }, // T-3日故障率
      { wch: 20 }, // 影响算力（E）
      { wch: 15 }, // 影响占比
      { wch: 15 }, // 影响产出（BTC）

      { wch: 15 }, // 限电影响
      { wch: 15 }, // 高温影响
      { wch: 15 }, // 限电算力
      { wch: 15 }, // 高温算力
      { wch: 15 }, // ***遗漏

      { wch: 50 }, // 事件描述
    ];

    worksheet["!cols"] = columnWidths;

    XLSX.utils.book_append_sheet(workbook, worksheet, t("账户日报"));
    XLSX.writeFile(workbook, t("账户日报_{{selectedDate}}.xlsx", { selectedDate: selectedDate }));
  };
  // const [dashboardData, setDashboardData] =

  // const dashboardData = [
  //   { title: "平均有效率", value: "85.3%", change: "+1.5%" },
  //   { title: "理论算力", value: "78.6 PH/s", change: "+3.2%" },
  //   { title: "托管台数", value: "1,248", change: "+2.3%" },
  //   { title: "在线率", value: "99.1%", change: "+0.8%" },
  //   { title: "影响占比", value: "12.5%", change: "-0.6%" },
  //   { title: "总故障率", value: "3.8%", change: "+0.2%" },
  //   { title: "限电占比", value: "7.3%", change: "+0.8%" },
  //   { title: "高温占比", value: "5.1%", change: "+0.3%" },
  // ];

  return (
    <div className="min-h-screen">
      <div className="mx-auto">
        {data.some((row) => row.transfer?.missingSettlement || row.transfer?.missingCapacity) && (
          <div className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {t("关联账户缺少结算或理论算力，汇总仅反映已收到的数据，暂不计算缺失部分的影响。")}
          </div>
        )}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold text-gray-800">
              {t("账户日报")}
              <span className="text-sm text-gray-500 ml-2"> ({selectedDate || formattedDate})</span>
            </h1>
            <DatePicker
              className="w-40"
              placeholder={t("选择日期")}
              onChange={(_: any, dateString: string | string[]) => {
                setSelectedDate(dateString);
              }}
            />
          </div>

          {/* <DashboardCards data={dashboardData} /> */}
          <DashboardCardsV2 data={statistics} loading={loading} />
        </div>
        <div
          ref={tableRef}
          style={{ borderRadius: "3px" }}
          className={`mb-6 border-radius-3  rounded-lg bg-white p-6 shadow-sm transition-all duration-300 ${isTableFixed ? "sticky top-0 z-10" : ""}`}
        >
          <div className="mb-6 flex items-center justify-between">
            {/* <Select
              mode="multiple"
              size={"middle"}
              placeholder="选择场地"
              // className="w-80"
              style={{ minWidth: "200px" }}
              options={siteOptions}
              onChange={handleSitesChange}
              maxTagCount={3}
            />
            &nbsp;&nbsp; */}
            <Select
              mode="multiple"
              size={"middle"}
              placeholder={t("选择账户")}
              // className="w-80"
              style={{ minWidth: "200px" }}
              options={siteOptions}
              onChange={handleSitesChange}
              maxTagCount={3}
            />
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              onClick={exportToCSV}
              className="!rounded-button"
            >
              {t("导出报表")}
            </Button>
          </div>
          <Table<DataType>
            columns={columns}
            loading={loading}
            dataSource={displayRows}
            onChange={(pagination, _filters, sorter, extra) => {
              setPageSize(pagination.pageSize ?? 20);
              if (extra.action === "sort") {
                const active = Array.isArray(sorter) ? sorter[0] : sorter;
                setSort({ key: String(active?.columnKey ?? ""), order: active?.order });
              }
            }}
            scroll={{ x: 1500 }}
            sticky={true}
            pagination={{
              pageSize: pageSize, // 使用动态 pageSize
              showSizeChanger: true,
              showQuickJumper: true,
              showTotal: (total) => t("共 {{total}} 条", { total: total }),
            }}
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

        /* .custom-table .ant-table-tbody > tr:hover > td {
        //   background-color: #f0f7ff;
        // }

        // .custom-table .ant-table-tbody > tr:nth-child(even) {
        //   background-color: #fafafa;
        // }*/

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
