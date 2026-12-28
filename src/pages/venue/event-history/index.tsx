import { useMemo, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Checkbox, Empty, Input, Spin } from "antd";
import dayjs from "dayjs";
import { ArrowLeft, Clock3, History, Info, MapPin, Search } from "lucide-react";
import { compareEventHistory, type HistoryRecord } from "./compare";
import { ROUTE_PATHS } from "@/constants/common";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";

import { t } from "@/locales";
import { fetchEventHistory } from "@/pages/venue/api";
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

function valueText(name: string, value: string | null) {
  if (value === null || value === "") return null;
  if (name === "is_sleep") {
    if (value === "1" || value === "true") return t("是");
    if (value === "0" || value === "false") return t("否");
  }
  return value;
}

function HistoryRecords({ items, search }: { items: HistoryRecord[]; search: string }) {
  const labels = fieldLabels();
  const keyword = search.trim().toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(keyword);
  const unset = <span className="text-slate-400">{t("未填写")}</span>;
  const groups = items.map((item, index) => {
    const time = dayjs(item.created_at).format("YYYY-MM-DD HH:mm:ss");
    const actor = item.actor || t("未知");
    const created = item.action === "create";
    const action = created ? t("新增事件") : t("修改");
    const matchGroup = !keyword || [time, actor, action].some(matches);
    const fields = item.fields
      .map(({ name, old, new: next }) => ({
        name,
        label: labels[name as keyof typeof labels] ?? name,
        before: old === undefined ? (created ? "—" : t("未记录")) : valueText(name, old),
        after: valueText(name, next),
      }))
      .filter(
        ({ label, before, after }) =>
          matchGroup || matches(label) || matches(before ?? t("未填写")) || matches(after ?? t("未填写")),
      );
    if (!fields.length) return null;

    const timestamp = (
      <time className="tabular-nums text-slate-500" dateTime={item.created_at}>
        {time}
      </time>
    );
    const comparisonHint =
      item.snapshot && !created ? t("旧版履历按相邻记录对比，未提交的字段沿用上次记录值") : undefined;
    const badge = (
      <span
        title={comparisonHint}
        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${created ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}
      >
        {action}
        {comparisonHint && <Info size={12} className="cursor-help" aria-label={comparisonHint} />}
      </span>
    );
    return (
      <tbody key={index} className="border-t border-slate-200 hover:[&_td[rowspan]]:bg-blue-50/50">
        <tr className="bg-slate-50 lg:hidden">
          <th scope="rowgroup" colSpan={3} className="px-3 py-2 font-normal">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {timestamp}
              <span className="font-medium">{actor}</span>
              {badge}
            </div>
          </th>
        </tr>
        {fields.map(({ name, label, before, after }, row) => (
          <tr key={name} className="border-t border-slate-100 align-top hover:bg-blue-50/50">
            {row === 0 && (
              <>
                <td rowSpan={fields.length} className="hidden pl-6 pr-2 lg:table-cell">
                  <div className="sticky top-[3.125rem]">{timestamp}</div>
                </td>
                <td rowSpan={fields.length} className="hidden px-3 lg:table-cell">
                  <div className="sticky top-[3.125rem]">{actor}</div>
                </td>
                <td rowSpan={fields.length} className="hidden px-3 lg:table-cell">
                  <div className="sticky top-[3.125rem]">{badge}</div>
                </td>
              </>
            )}
            <th scope="row" className="px-3 font-medium text-slate-700">
              {label}
            </th>
            <td className="whitespace-pre-wrap px-3 text-slate-500">{before ?? unset}</td>
            <td className="whitespace-pre-wrap px-3 font-medium text-slate-900">{after ?? unset}</td>
          </tr>
        ))}
      </tbody>
    );
  });

  if (!groups.some(Boolean)) return <Empty className="py-10" description={t("暂无匹配数据")} />;
  return (
    <div className="overflow-auto rounded-b-xl lg:max-h-[max(16rem,calc(100dvh-var(--app-header-height)-9rem))]">
      <table
        className="w-full table-fixed text-left text-[13px] leading-5 [overflow-wrap:anywhere] [&_td]:py-2.5 [&_th]:py-2.5"
        aria-label={t("修改履历")}
      >
        <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 shadow-[0_1px_0_#e2e8f0] [&_th]:font-medium">
          <tr>
            <th scope="col" className="hidden w-[11.5rem] pl-6 pr-2 lg:table-cell">
              {t("操作时间")}
            </th>
            <th scope="col" className="hidden w-[13%] px-3 lg:table-cell">
              {t("操作者")}
            </th>
            <th scope="col" className="hidden w-28 px-3 lg:table-cell">
              {t("操作类型")}
            </th>
            <th scope="col" className="w-[26%] px-3 lg:w-[16%]">
              {t("字段")}
            </th>
            <th scope="col" className="px-3">
              {t("修改前")}
            </th>
            <th scope="col" className="px-3">
              {t("修改后")}
            </th>
          </tr>
        </thead>
        {groups}
      </table>
    </div>
  );
}

export default function EventHistoryPage() {
  const { eventId: id = "" } = useParams();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [showInitial, setShowInitial] = useState(false);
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
  const { records, hasInitialValues } = useMemo(
    () => compareEventHistory(history.data ?? [], showInitial),
    [history.data, showInitial],
  );

  return (
    <main className="rounded-xl border border-slate-200 bg-white text-slate-800">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-slate-200 px-4 py-4 sm:px-6 xl:grid-cols-[minmax(0,1fr)_auto_auto]">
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
        {!warning && history.isSuccess && history.data.length > 0 && (
          <div className="col-span-2 flex flex-wrap items-center gap-3 xl:col-span-1">
            {hasInitialValues && (
              <Checkbox
                className="shrink-0"
                checked={showInitial}
                onChange={(event) => setShowInitial(event.target.checked)}
              >
                {t("显示初始值")}
              </Checkbox>
            )}
            <div className="min-w-0 flex-1 basis-56 xl:w-60 xl:flex-none 2xl:w-72">
              <Input
                allowClear
                prefix={<Search size={15} className="mr-1 text-slate-400" aria-hidden />}
                placeholder={t("搜索操作者、字段或内容")}
                aria-label={t("搜索操作者、字段或内容")}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
        )}
        <Button
          className="col-start-2 row-start-1 xl:col-start-3"
          icon={<ArrowLeft size={15} aria-hidden />}
          onClick={() => (fromList ? navigate(-1) : navigate(ROUTE_PATHS.eventAnalysis, { replace: true }))}
        >
          {t("返回事件列表")}
        </Button>
      </header>
      {!warning && history.isSuccess ? (
        records.length ? (
          <HistoryRecords items={records} search={search} />
        ) : (
          <Empty
            className="py-10"
            description={
              hasInitialValues ? t("暂无可对比的变更，勾选“显示初始值”可查看首次记录的值") : t("暂无修改履历")
            }
          />
        )
      ) : (
        <div className="p-4 sm:p-6">
          {warning ? (
            <Alert type="warning" message={warning} showIcon />
          ) : history.isPending ? (
            <div className="py-12 text-center">
              <Spin />
            </div>
          ) : (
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
          )}
        </div>
      )}
    </main>
  );
}
