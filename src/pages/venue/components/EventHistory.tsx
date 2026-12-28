import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Drawer, Empty, Spin, Tag, Timeline } from "antd";
import dayjs from "dayjs";

import { t } from "@/locales";
import { type EventHistoryItem, fetchEventHistory } from "@/pages/venue/api";

type HistoryProps = {
  organization: string;
  record: { id: number; venue_name: string; log_type: string; start_time: string };
};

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
    <section>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <strong>{item.actor || t("未知")}</strong>
        <Tag color={item.action === "create" ? "green" : "blue"}>
          {item.action === "create" ? t("新增事件") : t("修改")}
        </Tag>
        <time className="text-xs text-gray-500" dateTime={item.created_at}>
          {dayjs(item.created_at).format("YYYY-MM-DD HH:mm:ss")}
        </time>
      </div>
      <table className="w-full table-fixed text-left text-sm [overflow-wrap:anywhere]">
        <thead className="bg-gray-50 text-gray-500">
          <tr>
            <th className="w-1/4 p-2 font-medium">{t("字段")}</th>
            {!item.snapshot && <th className="p-2 font-medium">{t("修改前")}</th>}
            <th className="p-2 font-medium">{item.snapshot ? t("当时记录") : t("修改后")}</th>
          </tr>
        </thead>
        <tbody>
          {item.fields.map((field) => (
            <tr key={field.name} className="border-b border-gray-100 align-top">
              <th scope="row" className="p-2 font-normal text-gray-500">
                {labels[field.name as keyof typeof labels] ?? field.name}
              </th>
              {!item.snapshot && (
                <td className="whitespace-pre-wrap p-2 text-gray-500">
                  {displayValue(field.name, field.old)}
                </td>
              )}
              <td className="whitespace-pre-wrap p-2">{displayValue(field.name, field.new)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function HistoryContent({ eventId, scope }: { eventId: number; scope: string }) {
  const history = useQuery({
    queryKey: ["event-history", scope, eventId],
    queryFn: ({ signal }) => fetchEventHistory(eventId, signal),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  if (history.isPending)
    return (
      <div className="py-12 text-center">
        <Spin />
      </div>
    );
  if (history.isError) {
    return (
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
    );
  }
  if (!history.data.length) return <Empty description={t("暂无修改履历")} />;
  return (
    <Timeline
      className="mt-3"
      items={history.data.map((item) => ({
        color: item.action === "create" ? "green" : "blue",
        children: <Changes item={item} />,
      }))}
    />
  );
}

export default function EventHistory({ record, organization }: HistoryProps) {
  const scope = JSON.stringify([localStorage.getItem("user_id"), organization, record.id]);
  return <HistoryButton key={scope} scope={scope} record={record} />;
}

function HistoryButton({ record, scope }: { record: HistoryProps["record"]; scope: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="link" size="small" className="!px-0" onClick={() => setOpen(true)}>
        {t("修改履历")}
      </Button>
      {open && (
        <Drawer
          open
          width="min(680px, 100vw)"
          title={`${t("修改履历")} #${record.id}`}
          onClose={() => setOpen(false)}
        >
          <div className="mb-6 break-words text-gray-500">
            {[record.venue_name, record.log_type, record.start_time].filter(Boolean).join(" · ")}
          </div>
          <HistoryContent eventId={record.id} scope={scope} />
        </Drawer>
      )}
    </>
  );
}
