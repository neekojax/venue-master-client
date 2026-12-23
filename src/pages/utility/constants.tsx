import { Activity, Blocks, Calculator, Gauge, Newspaper, TrendingUp } from "lucide-react";
import assetIllustration from "./asset-system.svg";
import maintenanceIllustration from "./maintenance-system.svg";
import type { ChartDataPoint, UtilityTool } from "./types";
import { getAssetAppUrl, getMaintenanceAppUrl } from "@/utils/runtime-config";

import { t } from "@/locales";

export const BUSINESS_SYSTEMS = [
  {
    id: "asset-management",
    name: t("资产管理系统"),
    description: t("管理矿机入库、分配与盘点，查看资产状态。"),
    illustration: assetIllustration,
    url: getAssetAppUrl(),
  },
  {
    id: "maintenance",
    name: t("维修管理系统"),
    description: t("登记矿机故障，跟踪维修进度和备件用量。"),
    illustration: maintenanceIllustration,
    url: getMaintenanceAppUrl(),
  },
];

export const UTILITY_TOOLS: UtilityTool[] = [
  {
    id: "global-hashrate",
    name: t("全网算力"),
    description: t("查看比特币全网平均算力的历史变化。"),
    icon: <Activity />,
    iconClass: "bg-blue-50 text-blue-600",
    url: "https://mempool.space/graphs/mining/hashrate-difficulty",
  },
  {
    id: "global-difficulty",
    name: t("全网难度趋势"),
    description: t("查看下次挖矿难度调整的预计时间和幅度。"),
    icon: <Gauge />,
    iconClass: "bg-violet-50 text-violet-600",
    url: "https://www.antpool.com/coinInfo?coinType=BTC&currency=USD",
  },
  {
    id: "hashprice",
    name: t("Hashprice 指数"),
    description: t("跟踪单位算力的每日收益（USD/TH/day）。"),
    icon: <TrendingUp />,
    iconClass: "bg-amber-50 text-amber-600",
    url: "https://data.hashrateindex.com/network-data/bitcoin-hashprice-index",
  },
  {
    id: "mining-calculator",
    name: t("挖矿收益计算器"),
    description: t("按矿机型号、全网难度和币价估算每日收益。"),
    icon: <Calculator />,
    iconClass: "bg-teal-50 text-teal-600",
    url: "https://explorer.cloverpool.com/zh-CN/btc/mining-calculator",
  },
  {
    id: "btc-explorer",
    name: t("Cloverpool 浏览器"),
    description: t("查询比特币区块、地址和交易确认情况。"),
    icon: <Blocks />,
    iconClass: "bg-sky-50 text-sky-600",
    url: "https://explorer.cloverpool.com/zh-CN/btc",
  },
  {
    id: "cryptopanic",
    name: t("CryptoPanic 资讯"),
    description: t("浏览全球加密货币新闻和市场动态。"),
    icon: <Newspaper />,
    iconClass: "bg-rose-50 text-rose-600",
    url: "https://cryptopanic.com/",
  },
];

export const PERFORMANCE_DATA: ChartDataPoint[] = [
  { date: "01-05", value: 82 },
  { date: "01-07", value: 78 },
  { date: "01-09", value: 85 },
  { date: "01-11", value: 88 },
  { date: "01-13", value: 84 },
  { date: "01-15", value: 82 },
  { date: "01-17", value: 84 },
  { date: "01-19", value: 88 },
  { date: "01-21", value: 75 },
  { date: "01-23", value: 72 },
  { date: "01-25", value: 68 },
  { date: "01-27", value: 70 },
  { date: "01-29", value: 74 },
  { date: "01-31", value: 72 },
  { date: "02-02", value: 78 },
];
