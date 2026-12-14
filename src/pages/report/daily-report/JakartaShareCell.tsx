import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Drawer, message, Spin } from "antd";
import { ExternalLink } from "lucide-react";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import { formatSettlementAmount } from "@/utils/format";

import { fetchGet } from "@/helper/fetchHelper";
import { t } from "@/locales";

export const jakartaVenueId = "254";
type Metric = "profit_btc" | "hashrate_ths";
type Amounts = Record<Metric, string>;

interface AccountSettlement {
  reconciliation_account_id?: string;
  account_name: string;
  settlement: Amounts | null;
}

interface Comparison {
  settlement_date: string;
  organization: string;
  beneficiary_venue_id: number;
  venue_name: string;
  share_bps: number;
  required_account_count: number;
  configured_account_count: number;
  reported_account_count: number;
  source_accounts?: AccountSettlement[];
  source_total: Amounts | null;
  expected: Amounts | null;
  actual: Amounts | null;
  difference: Amounts | null;
  status: "matched" | "mismatch" | "incomplete";
  issues: string[];
}

const issues: Record<string, string> = {
  source_account_count_mismatch: "配置的来源账户数与约定不符",
  source_records_missing: "部分来源账户缺少当日账单",
  source_share_rate_mismatch: "来源账户的分成配置与约定不符",
  actual_settlement_missing: "场地尚无当日正式结算",
  actual_settlement_duplicated: "正式矿池当天有重复结算记录",
};

function share(data: Comparison, metric: Metric): string | null {
  if (!data.source_total || !data.actual || data.status === "incomplete") return null;
  const total = Number(data.source_total[metric]);
  const actual = Number(data.actual[metric]);
  if (total === 0 || !Number.isFinite(total) || !Number.isFinite(actual)) return null;
  return `${((actual / total) * 100).toFixed(2)}%`;
}

async function openObserver(venueId: number, accountId: string, accountName: string) {
  // 在点击事件中先打开标签页，避免异步取回链接后被浏览器拦截。
  const tab = window.open("about:blank", "_blank");
  if (!tab) {
    message.warning(t("请允许浏览器打开新标签页后重试"));
    return;
  }
  tab.opener = null;
  try {
    const { data } = await fetchGet(`/miningPool/reconciliation/CANG/${venueId}/observer/${accountId}`);
    const url = new URL(data.observer_url);
    if (
      url.protocol !== "https:" ||
      !["antpool.com", "www.antpool.com", "v3.antpool.com", "v3.antcastle.com"].includes(url.hostname) ||
      url.searchParams.get("observerUserId") !== accountName
    ) {
      throw new Error("Invalid observer link");
    }
    if (!tab.closed) tab.location.replace(url.href);
  } catch {
    tab.close();
    message.error(t("无法打开该子账户的观察者页面"));
  }
}

function AccountDetails({ data }: { data: Comparison }) {
  const { organization, allows } = useOrganizationPermissions();
  const canOpen = organization === data.organization && allows("mining-account:read");
  const accounts = data.source_accounts;
  const title = t("子账户当日明细");
  return (
    <section>
      <h3 className="mb-2 font-semibold">{title}</h3>
      {!accounts || accounts.length === 0 ? (
        <p className="text-sm text-slate-600">
          {accounts ? t("暂无已配置的对账账户") : t("当前对账数据未包含逐户明细")}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label={title} className="w-full text-sm tabular-nums">
            <thead className="whitespace-nowrap bg-slate-50">
              <tr>
                <th scope="col" className="p-2 text-left">
                  {t("子账户名称")}
                </th>
                <th scope="col" className="p-2 text-right">
                  {t("结算算力（TH/s）")}
                </th>
                <th scope="col" className="p-2 text-right">
                  {t("结算收益（BTC）")}
                </th>
                <th scope="col" className="p-2 text-left">
                  {t("账单状态")}
                </th>
              </tr>
            </thead>
            <tbody>
              {accounts.map(({ reconciliation_account_id: id, account_name, settlement }) => (
                <tr key={id ?? account_name} className="border-b border-slate-100">
                  <th scope="row" className="min-w-28 break-all p-2 text-left font-normal">
                    {canOpen && id ? (
                      <Button
                        type="link"
                        size="small"
                        className="!h-auto !gap-1 !whitespace-normal !p-0 !text-left"
                        title={t("在新标签页打开 AntPool 观察者页面")}
                        onClick={() => void openObserver(data.beneficiary_venue_id, id, account_name)}
                      >
                        {account_name}
                        <ExternalLink size={13} aria-hidden="true" className="shrink-0" />
                      </Button>
                    ) : (
                      account_name
                    )}
                  </th>
                  <td className="whitespace-nowrap p-2 text-right">
                    {formatSettlementAmount(settlement?.hashrate_ths)}
                  </td>
                  <td className="whitespace-nowrap p-2 text-right">
                    {formatSettlementAmount(settlement?.profit_btc)}
                  </td>
                  <td className="whitespace-nowrap p-2">
                    {settlement ? (
                      t("已结算")
                    ) : (
                      <span className="font-semibold text-amber-800">{t("缺账")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Detail({ data, metric }: { data: Comparison; metric: Metric }) {
  const rate = (data.share_bps / 100).toFixed(2) + "%";
  const metrics: Metric[] =
    metric === "profit_btc" ? ["profit_btc", "hashrate_ths"] : ["hashrate_ths", "profit_btc"];
  const rows: [string, (key: Metric) => string][] = [
    [t("来源账户已采合计"), (key) => formatSettlementAmount(data.source_total?.[key])],
    [t("约定分成"), () => rate],
    [t("应分结算"), (key) => formatSettlementAmount(data.expected?.[key])],
    [t("场地实际结算"), (key) => formatSettlementAmount(data.actual?.[key])],
    [t("差额（实际 − 应分）"), (key) => formatSettlementAmount(data.difference?.[key])],
    [t("实际分成比例"), (key) => share(data, key) ?? "—"],
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{data.venue_name}</strong>
        <span className="tabular-nums">{data.settlement_date}</span>
      </div>
      <div>
        {t("已采账户 {{reported}} / {{required}}，已配置 {{configured}} 户", {
          reported: data.reported_account_count,
          required: data.required_account_count,
          configured: data.configured_account_count,
        })}
      </div>
      {data.status === "incomplete" && (
        <Alert
          type="warning"
          showIcon
          message={t("账单待齐")}
          description={data.issues.map((issue) => t(issues[issue] || "账单待核实")).join(" · ")}
        />
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="bg-slate-50">
              <th scope="col" className="p-2 text-left">
                {t("项目")}
              </th>
              {metrics.map((key) => (
                <th scope="col" className="p-2 text-right" key={key}>
                  {key === "profit_btc" ? t("产出（BTC）") : t("算力 (TH/s)")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label} className="border-b border-slate-100">
                <th scope="row" className="p-2 text-left font-normal">
                  {label}
                </th>
                {metrics.map((key) => (
                  <td key={key} className="p-2 text-right">
                    {value(key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-slate-600">
        {t("实际分成比例 = 场地实际结算 ÷ 来源账户结算合计。合计为零时显示 —。")}
      </p>
      <AccountDetails data={data} />
    </div>
  );
}

interface CellProps {
  date: string;
  venueId: string;
  metric: Metric;
  reloadTick: number;
  value: string;
}

export default function JakartaShareCell({ date, venueId, metric, reloadTick, value }: CellProps) {
  const [open, setOpen] = useState(false);
  // 两个单元格共享当天的一次请求，日报刷新时一起重新取数。
  const query = useQuery({
    queryKey: ["jakarta-settlement-share", venueId, date, reloadTick],
    queryFn: async ({ signal }) => {
      const response = await fetchGet(`/miningPool/reconciliation/CANG/${venueId}/${date}`, undefined, {
        signal,
      });
      const data: Comparison = response.data;
      if (
        data?.organization !== "CANG" ||
        String(data.beneficiary_venue_id) !== venueId ||
        data.settlement_date !== date
      ) {
        throw new Error(t("对账结果与当前日报不一致"));
      }
      return data;
    },
    staleTime: 0,
  });
  const data = query.isError ? undefined : query.data;
  let label = t("对账加载中");
  if (query.isError) label = t("对账未获取");
  if (data) {
    const actualShare = share(data, metric);
    label = actualShare
      ? t("实分 {{rate}}", { rate: actualShare })
      : data.status === "incomplete"
        ? t("账单待齐")
        : t("实分 —");
  }
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span>{value}</span>
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <Button
          type="link"
          size="small"
          className="!h-auto !p-0 !text-xs"
          onClick={() => setOpen(true)}
          aria-label={`${metric === "profit_btc" ? t("产出分成详情") : t("算力分成详情")} · ${label}`}
        >
          {label}
        </Button>
        {data && (
          <small className="whitespace-nowrap text-slate-500">
            {t("约定 {{rate}}", { rate: (data.share_bps / 100).toFixed(2) + "%" })}
          </small>
        )}
      </div>
      {open && (
        <Drawer
          open
          title={metric === "profit_btc" ? t("产出分成详情") : t("算力分成详情")}
          width="min(720px, 100vw)"
          onClose={() => setOpen(false)}
        >
          {query.isError ? (
            <Alert
              type="warning"
              showIcon
              message={t("未能读取当日对账")}
              action={
                <Button size="small" loading={query.isFetching} onClick={() => void query.refetch()}>
                  {t("重试")}
                </Button>
              }
            />
          ) : data ? (
            <Detail data={data} metric={metric} />
          ) : (
            <Spin />
          )}
        </Drawer>
      )}
    </div>
  );
}
