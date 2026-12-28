import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Empty, Spin } from "antd";
import dayjs from "dayjs";
import { ArrowLeft, Clock3, History, MapPin, UserRound } from "lucide-react";
import { ROUTE_PATHS } from "@/constants/common";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";

import { t } from "@/locales";
import { type EventHistoryItem, fetchEventHistory } from "@/pages/venue/api";
import type { EventHistorySource } from "@/pages/venue/components/EventHistory";

const fieldLabels = () => ({
  venue_id: t("场地"),
  pool_id: t("子账户"),
  log_date: t("事件日期"),
  start_time: t("开始时间"),
  end_time: t("结束时间"),
  log_type: t("事件类型"),
  machine_model: t("机器型号"),
  machine_status: t("机器状态"),
  impact_count: t("影响台数"),
  impact_power_loss: t("影响算力"),
  actual_loss_hashrate: t("影响算力（小智测算）"),
  event_reason: t("事件原因"),
  resolution_measures: t("解决措施"),
  is_sleep: t("是否休眠"),
});

function displayValue(name: string, value: string | null) {
  if (value === null || value === "") return <span className="text-gray-400">{t("未填写")}</span>;
  if (name === "is_sleep") return value === "1" || value === "true" ? t("是") : t("否");
  return value;
}

function Changes({ item }: { item: EventHistoryItem }) {
  const labels = fieldLabels();
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <table className="w-full table-fixed text-left text-sm [overflow-wrap:anywhere]">
        <thead className="bg-slate-50 text-xs text-slate-600">
          <tr>
            <th scope="col" className="w-[5.5rem] px-3 py-2 font-medium sm:w-1/5">
              {t("字段")}
            </th>
            {!item.snapshot && (
              <th scope="col" className="px-3 py-2 font-medium">
                {t("修改前")}
              </th>
            )}
            <th scope="col" className="px-3 py-2 font-medium">
              {item.snapshot ? t("当时记录") : t("修改后")}
            </th>
          </tr>
        </thead>
        <tbody>
          {item.fields.map((field) => (
            <tr key={field.name} className="border-t border-slate-100 align-top">
              <th scope="row" className="px-3 py-2.5 font-normal text-slate-600">
                {labels[field.name as keyof typeof labels] ?? field.name}
              </th>
              {!item.snapshot && (
                <td className="whitespace-pre-wrap px-3 py-2.5 text-slate-500">
                  {displayValue(field.name, field.old)}
                </td>
              )}
              <td className="whitespace-pre-wrap px-3 py-2.5 text-slate-900">
                {displayValue(field.name, field.new)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HistoryRecords({ items }: { items: EventHistoryItem[] }) {
  if (!items.length) return <Empty className="py-10" description={t("暂无修改履历")} />;
  return (
    <ol className="m-0 list-none p-0">
      {items.map((item, index) => {
        const created = item.action === "create";
        return (
          <li
            key={index}
            className="relative grid grid-cols-1 gap-2 pb-7 last:pb-0 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6"
          >
            <div className="flex flex-wrap items-center gap-2 text-sm sm:flex-col sm:items-start sm:gap-1">
              <time className="tabular-nums text-slate-500" dateTime={item.created_at}>
                {dayjs(item.created_at).format("YYYY-MM-DD HH:mm:ss")}
              </time>
              <span className="flex min-w-0 items-center gap-1.5 font-medium [overflow-wrap:anywhere]">
                <UserRound size={14} className="shrink-0 text-slate-400" aria-hidden />
                {item.actor || t("未知")}
              </span>
            </div>
            <div className="min-w-0 sm:pl-5">
              {index < items.length - 1 && (
                <div className="absolute left-[11.5rem] top-3 hidden h-full border-l border-slate-200 sm:block" />
              )}
              <div className="relative mb-2.5 flex items-center">
                <span
                  className={`absolute -left-5 hidden size-2.5 -translate-x-1/2 rounded-full ring-4 ring-white sm:block ${created ? "bg-emerald-500" : "bg-blue-500"}`}
                />
                <span
                  className={`rounded px-2 py-0.5 text-xs font-medium ${created ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}
                >
                  {created ? t("新增事件") : t("修改")}
                </span>
              </div>
              <Changes item={item} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function EventHistoryPage() {
  const { eventId: id = "" } = useParams();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { organization, allows, isPending, error } = useOrganizationPermissions();
  const userId = localStorage.getItem("user_id");
  const eventId = Number(id);
  const validId = /^[1-9]\d*$/.test(id) && Number.isSafeInteger(eventId);
  const sameOrganization = (params.get("organization") ?? organization) === organization;
  const allowed = allows("event:list");
  const source: EventHistorySource | undefined = state?.eventHistorySource;
  const fromList = source?.id === eventId && source.organization === organization && source.userId === userId;

  let warning = "";
  if (!validId) warning = t("事件编号无效");
  else if (!sameOrganization) warning = t("请切换到事件所属组织后再查看");
  else if (error) warning = t("读取当前组织权限失败");
  else if (!isPending && !allowed) warning = t("无权访问此页面");

  const history = useQuery({
    queryKey: ["event-history", userId, organization, eventId],
    queryFn: ({ signal }) => fetchEventHistory(eventId, signal),
    enabled: !warning && allowed,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  return (
    <main className="rounded-xl border border-slate-200 bg-white text-slate-800">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
        <div className="contents min-w-0 items-center gap-3 sm:flex">
          <div className="hidden size-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 sm:flex">
            <History size={21} aria-hidden />
          </div>
          <div className="contents min-w-0 sm:block">
            <h1 className="m-0 flex flex-wrap items-baseline gap-2 text-lg font-semibold text-slate-900">
              {t("修改履历")}
              {validId && <span className="text-sm font-normal text-slate-500">#{eventId}</span>}
            </h1>
            {!warning && history.isSuccess && fromList && (
              <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 sm:mt-1">
                <span className="flex min-w-0 items-center gap-1 [overflow-wrap:anywhere]">
                  <MapPin size={14} className="shrink-0" aria-hidden />
                  {source.venue_name}
                </span>
                <span>{source.log_type}</span>
                <span className="flex items-center gap-1">
                  <Clock3 size={14} aria-hidden />
                  {t("开始时间")} {source.start_time}
                </span>
              </div>
            )}
          </div>
        </div>
        <Button
          className="col-start-2 row-start-1"
          icon={<ArrowLeft size={15} aria-hidden />}
          onClick={() => (fromList ? navigate(-1) : navigate(ROUTE_PATHS.eventAnalysis, { replace: true }))}
        >
          {t("返回事件列表")}
        </Button>
      </header>
      <div className="p-4 sm:p-6">
        {warning ? (
          <Alert type="warning" message={warning} showIcon />
        ) : history.isPending ? (
          <div className="py-12 text-center">
            <Spin />
          </div>
        ) : history.isError ? (
          <Alert
            type="error"
            showIcon
            message={t("无法加载事件修改履历")}
            action={
              <Button size="small" onClick={() => history.refetch()}>
                {t("重试")}
              </Button>
            }
          />
        ) : (
          <HistoryRecords items={history.data} />
        )}
      </div>
    </main>
  );
}
