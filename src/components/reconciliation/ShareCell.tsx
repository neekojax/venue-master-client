import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Drawer, message, Spin } from "antd";
import { ExternalLink } from "lucide-react";
import { agreed, type Day, type Metric, share, sharePath, type Week } from "./useReconciliation";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import { getLoginAccountId } from "@/utils/account-preferences";
import { formatSettlementAmount } from "@/utils/format";

import { fetchGet } from "@/helper/fetchHelper";
import { t } from "@/locales";

const issues: Record<string, string> = {
  source_records_missing: "部分来源账户缺少当日账单",
  source_share_rate_mismatch: "来源账户的分成配置与约定不符",
  actual_settlement_missing: "场地尚无当日正式结算",
  actual_settlement_duplicated: "正式矿池当天有重复结算记录",
};

async function openObserver(organization: string, venueId: number, accountId: string, accountName: string) {
  // 在点击事件中先打开标签页，避免异步取回链接后被浏览器拦截。
  const tab = window.open("about:blank", "_blank");
  if (!tab) {
    message.warning(t("请允许浏览器打开新标签页后重试"));
    return;
  }
  tab.opener = null;
  try {
    const { data } = await fetchGet(`${sharePath(organization, venueId)}/observer/${accountId}`);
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

function AccountDetails({ data }: { data: Day }) {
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
                        onClick={() =>
                          void openObserver(data.organization, data.beneficiary_venue_id, id, account_name)
                        }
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

function Detail({ data, metric }: { data: Day; metric: Metric }) {
  const rate = agreed(data);
  const metrics: Metric[] =
    metric === "profit_btc" ? ["profit_btc", "hashrate_ths"] : ["hashrate_ths", "profit_btc"];
  const rows: [string, (key: Metric) => string][] = [
    [t("来源账户已采合计"), (key) => formatSettlementAmount(data.source_total?.[key])],
    [t("额定分成"), () => rate],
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

export function DayDrawer({ day, metric, onClose }: { day: Day; metric: Metric; onClose: () => void }) {
  const { organization, beneficiary_venue_id: id, settlement_date: date } = day;
  const query = useQuery({
    queryKey: ["reconciliation-detail", getLoginAccountId(), organization, id, date],
    queryFn: async ({ signal }) => {
      const response = await fetchGet(sharePath(organization, id) + "/" + date, undefined, { signal });
      const data: Day = response.data;
      if (
        data?.organization !== organization ||
        data.beneficiary_venue_id !== id ||
        data.settlement_date !== date
      )
        throw new Error(t("对账结果与当前日报不一致"));
      return data;
    },
    staleTime: 0,
    retry: 1,
  });
  return (
    <Drawer
      open
      title={metric === "profit_btc" ? t("产出分成详情") : t("算力分成详情")}
      width="min(720px, 100vw)"
      onClose={onClose}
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
      ) : query.data ? (
        <Detail data={query.data} metric={metric} />
      ) : (
        <Spin />
      )}
    </Drawer>
  );
}

function WeekDrawer({ week, metric, onClose }: { week: Week; metric: Metric; onClose: () => void }) {
  const [selected, setSelected] = useState<Day>();
  const profit = metric === "profit_btc";
  const unit = profit ? "BTC" : "PH/s";
  const value = (amount?: string) =>
    amount == null
      ? "—"
      : profit
        ? formatSettlementAmount(amount)
        : formatSettlementAmount((Number(amount) / 1000).toFixed(5));
  return (
    <Drawer
      open
      width="min(750px, 100vw)"
      onClose={onClose}
      title={profit ? t("周产出分成详情") : t("周算力分成详情")}
    >
      <div className="mb-3 flex flex-wrap justify-between gap-2">
        <strong>{week.days[0]?.venue_name}</strong>
        <span>
          {week.start_date} ~ {week.end_date}
        </span>
      </div>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-2 tabular-nums">
        <span>
          {profit ? t("区间产出") : t("日均算力")} {value(week.actual?.[metric])} {unit}
        </span>
        <span>
          {t("应分结算")} {value(week.expected?.[metric])}
        </span>
        <span>
          {t("差额（实际 − 应分）")} {value(week.difference?.[metric])}
        </span>
        <span>{t("实分 {{rate}}", { rate: share(week, metric) ?? "—" })}</span>
        <span>{t("额定 {{rate}}", { rate: agreed(week) })}</span>
      </div>
      {week.incomplete_days > 0 && (
        <Alert
          type="warning"
          showIcon
          message={
            week.share_bps === null
              ? t("来源账户的分成配置与约定不符")
              : t("{{count}} 天未齐", { count: week.incomplete_days })
          }
        />
      )}
      <div className="mt-3 overflow-x-auto">
        <table
          className="w-full whitespace-nowrap text-right text-sm tabular-nums"
          aria-label={t("逐日分成核对")}
        >
          <thead className="bg-slate-50">
            <tr>
              <th className="p-2 text-left">{t("日期")}</th>
              <th className="p-2">
                {t("实际结算")} ({unit})
              </th>
              <th className="p-2">{t("应分结算")}</th>
              <th className="p-2">{t("差额")}</th>
              <th className="p-2">{t("实分比例")}</th>
            </tr>
          </thead>
          <tbody>
            {[...week.days].reverse().map((d) => (
              <tr key={d.settlement_date} className="border-b border-slate-100">
                <td className="p-2 text-left">
                  <Button type="link" size="small" className="!p-0" onClick={() => setSelected(d)}>
                    {d.settlement_date}
                  </Button>
                </td>
                <td className="p-2">{value(d.actual?.[metric])}</td>
                <td className="p-2">{value(d.expected?.[metric])}</td>
                <td className={Number(d.difference?.[metric]) < 0 ? "p-2 text-red-600" : "p-2"}>
                  {value(d.difference?.[metric])}
                </td>
                <td className="p-2">
                  {d.status === "incomplete" ? incompleteLabel(d) : (share(d, metric) ?? "—")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected && <DayDrawer day={selected} metric={metric} onClose={() => setSelected(undefined)} />}
    </Drawer>
  );
}

function incompleteLabel(data: Day | Week) {
  if (data.share_bps === null) return t("比例配置异常");
  if ("incomplete_days" in data) return t("{{count}} 天未齐", { count: data.incomplete_days });
  const missing = data.configured_account_count - data.reported_account_count;
  if (missing) return t("缺 {{count}} 户", { count: missing });
  return data.issues.includes("actual_settlement_duplicated") ? t("账单待核实") : t("账单待齐");
}

export function ShareError({ retry }: { retry: () => void }) {
  return (
    <Alert
      type="warning"
      showIcon
      message={t("对账未获取")}
      action={
        <Button size="small" onClick={retry}>
          {t("重试")}
        </Button>
      }
    />
  );
}

interface CellProps {
  data?: Day | Week;
  metric: Metric;
  children: React.ReactNode;
}
export default function ShareCell({ data, metric, children }: CellProps) {
  const [open, setOpen] = useState(false);
  if (!data) return <>{children}</>;
  const incomplete = data.status === "incomplete";
  const label = incomplete ? incompleteLabel(data) : t("实分 {{rate}}", { rate: share(data, metric) ?? "—" });
  const title = metric === "profit_btc" ? t("产出分成详情") : t("算力分成详情");
  return (
    <div className="tabular-nums">
      <div>{children}</div>
      <div className="inline-flex flex-wrap items-baseline gap-x-1.5">
        <Button
          type="link"
          size="small"
          className={"!h-auto !p-0 !text-xs " + (incomplete ? "!text-amber-700" : "")}
          onClick={(e) => {
            e.stopPropagation();
            setOpen(true);
          }}
          aria-label={title + " · " + label}
        >
          {label}
        </Button>
        {data.share_bps != null && (
          <small className="whitespace-nowrap text-slate-500">
            {t("额定 {{rate}}", { rate: agreed(data) })}
          </small>
        )}
      </div>
      {open &&
        ("days" in data ? (
          <WeekDrawer week={data} metric={metric} onClose={() => setOpen(false)} />
        ) : (
          <DayDrawer day={data} metric={metric} onClose={() => setOpen(false)} />
        ))}
    </div>
  );
}
