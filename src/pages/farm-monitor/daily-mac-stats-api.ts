import axiosInstance from "@/helper/axiosInstance";
import { t } from "@/locales";

export const ghostStatusLabels = {
  pending: "待确认",
  confirming: "确认中",
  closed: "已闭环",
} as const;

export const ghostVerificationLabels = {
  unverified: "未核验",
  verifying: "核验中",
  verified: "核验通过",
  failed: "核验未通过",
  inconclusive: "无法核验",
  not_required: "无需核验",
} as const;

export interface DailyGhostMachine {
  added_count: number | null;
  offline_count: number | null;
  reason: string | null;
  status: keyof typeof ghostStatusLabels;
  verification_status: keyof typeof ghostVerificationLabels;
  verification_note: string | null;
  resolution: string | null;
  closed_at: string | null;
}

export function isGhostReasonMissing(record: DailyGhostMachine | null | undefined) {
  const hasChange = (record?.added_count ?? 0) > 0 || (record?.offline_count ?? 0) > 0;
  return hasChange && !record?.reason?.trim();
}

export interface AgentDailyMacStat {
  agent_name: string;
  site_name: string;
  stat_date: string;
  compare_date: string;
  unique_mac_count: number;
  previous_mac_count: number | null;
  added_mac_count: number | null;
  removed_mac_count: number | null;
  // 同场地同日所有 Agent 共用。null 表示未登记，旧版列表没有此字段。
  ghost_machine?: DailyGhostMachine | null;
  created_at: string;
  updated_at: string;
}

export interface MachineDailyRecord {
  id: number;
  stat_date: string;
  agent_id: number;
  mac_address: string;
  ip_address: string;
  miner_code: string;
  control_board_sn: string;
  miner_blacklisted: boolean;
  miner_whitelisted: boolean;
  last_seen_at: string;
  created_at: string;
  updated_at: string;
}

export interface DailyMacChangeDetail extends MachineDailyRecord {
  site_name: string;
  agent_name: string;
  compare_date: string;
}

export interface DailyMacChangesData {
  venueType: string;
  siteCode: string;
  stat_date: string;
  comparisons: { agent_name: string; compare_date: string }[];
  added_count: number;
  removed_count: number;
  added: DailyMacChangeDetail[];
  removed: DailyMacChangeDetail[];
}

export async function fetchDailyMacChanges(
  venueType: string,
  siteCode: string,
  statDate: string,
  signal?: AbortSignal,
): Promise<DailyMacChangesData> {
  const body = await axiosInstance.get<
    unknown,
    {
      success?: boolean;
      code?: number;
      message?: string;
      data?: DailyMacChangesData;
    }
  >(`minerHashrate/dailyMacChanges/${encodeURIComponent(venueType)}`, {
    params: { siteCode, date: statDate },
    signal,
  });
  if (body.success === false || (typeof body.code === "number" && body.code !== 0)) {
    throw new Error(body.message || t("操作失败"));
  }
  const data = body.data;
  if (
    !data ||
    !Array.isArray(data.added) ||
    !Array.isArray(data.removed) ||
    !Array.isArray(data.comparisons) ||
    !Number.isSafeInteger(data.added_count) ||
    !Number.isSafeInteger(data.removed_count) ||
    data.added_count !== data.added.length ||
    data.removed_count !== data.removed.length
  ) {
    throw new Error(t("MAC 增减明细数据格式不正确"));
  }
  return data;
}

export interface DailyMacListData<T> {
  siteCode?: string;
  miner_code?: string;
  stat_date?: string;
  list: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

interface ResponseEnvelope<T> {
  success?: boolean;
  code?: number;
  message?: string;
  data?: DailyMacListData<T>;
}

async function fetchDailyMacList<T>(
  endpoint: string,
  params: Record<string, string | number>,
  signal?: AbortSignal,
): Promise<DailyMacListData<T>> {
  const body = await axiosInstance.get<unknown, ResponseEnvelope<T>>(endpoint, { params, signal });
  if (body.success === false || (typeof body.code === "number" && body.code !== 0)) {
    throw new Error(body.message || t("操作失败"));
  }
  const data = body.data;
  if (!data || !Array.isArray(data.list) || typeof data.total !== "number") {
    throw new Error(t("每日 MAC 数据格式不正确"));
  }
  // 保留 null，避免把缺少对比基准的数据转成 0。
  return data;
}

export function fetchAgentDailyMacStats(
  venueType: string,
  siteCode: string,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
) {
  return fetchDailyMacList<AgentDailyMacStat>(
    `minerHashrate/agentDailyMacStats/${encodeURIComponent(venueType)}`,
    { siteCode, page, pageSize },
    signal,
  );
}

export function fetchMachineDailyRecords(
  venueType: string,
  siteCode: string,
  statDate: string,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
) {
  return fetchDailyMacList<MachineDailyRecord>(
    `minerHashrate/machineDailyRecords/${encodeURIComponent(venueType)}`,
    { siteCode, stat_date: statDate, page, pageSize },
    signal,
  );
}

export async function fetchDailyMacOverview(
  venueType: string,
  siteCode: string,
  statDate: string,
  signal?: AbortSignal,
): Promise<AgentDailyMacStat[]> {
  const rows: AgentDailyMacStat[] = [];
  let page = 1;
  // 接口没有日期筛选，按日期倒序翻页，取齐目标业务日的所有 Agent 后停止。
  while (true) {
    const data = await fetchAgentDailyMacStats(venueType, siteCode, page, 500, signal);
    rows.push(...data.list.filter((row) => row.stat_date === statDate));
    const lastDate = data.list.at(-1)?.stat_date;
    if (!data.hasMore || !lastDate || lastDate < statDate) return rows;
    page += 1;
  }
}

export async function exportMachineDailyRecords(venueType: string, siteCode: string, statDate: string) {
  const response = await axiosInstance.get<Blob>(
    `minerHashrate/machineDailyRecords/${encodeURIComponent(venueType)}/export`,
    {
      params: { siteCode, stat_date: statDate },
      responseType: "blob",
    },
  );
  // 错误响应仍是 JSON，不能作为 CSV 文件下载。
  if (response.data.type.includes("json")) {
    const body = JSON.parse(await response.data.text()) as { message?: string };
    throw new Error(body.message || t("下载失败，请稍后重试"));
  }
  return response.data;
}

export interface GhostReason extends DailyGhostMachine {
  updatedByName: string;
  updatedAt: string;
  revision: string;
}

export type GhostReasonInput = Partial<Omit<DailyGhostMachine, "closed_at">> & { revision?: string };

export class GhostReasonUnavailable extends Error {
  constructor() {
    super(t("当前环境尚未启用幽灵机原因"));
  }
}

export async function dailyGhostReasonRequest(
  venueType: string,
  siteCode: string,
  statDate: string,
  method: "get" | "post" | "put" | "delete",
  data?: GhostReasonInput,
  signal?: AbortSignal,
): Promise<GhostReason | null> {
  const result = await axiosInstance.request<
    unknown,
    { success: boolean; code?: number; message?: string; data: GhostReason | null }
  >({
    url: `minerHashrate/dailyMacChanges/${encodeURIComponent(venueType)}/ghostReason`,
    params: { siteCode, stat_date: statDate },
    method,
    data,
    signal,
    // 旧网关用 404 和固定的业务错误标识尚未注册的路由。
    validateStatus: (status) => (status >= 200 && status < 300) || status === 404,
  });
  if (!result.success) {
    if (result.code === 99999 && result.message === "未知路由") {
      throw new GhostReasonUnavailable();
    }
    throw new Error(result.message || t("幽灵机原因操作失败"));
  }
  return result.data;
}
