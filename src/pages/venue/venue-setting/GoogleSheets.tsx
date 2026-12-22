import { useState } from "react";
import { FileExcelOutlined, LinkOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, Tooltip } from "antd";
import { type Config, effectiveMode, modes, type Target, validLink } from "./sheetConfig";
import { SheetEditor } from "./SheetEditor";

import { fetchGet } from "@/helper/fetchHelper";
import { t } from "@/locales";

type Directory = { configs: Config[]; can_edit_default: boolean };
const faultLabels = ["故障关闭", "故障定时", "故障手动", "故障未配置"];
const eventLabels = ["事件关闭", "事件定时", "事件手动", "事件未配置"];

export function useGoogleSheets(org: string, enabled: boolean, canManage: boolean) {
  const [target, select] = useState<Target>();
  const endpoint = "/venue/googleSheetConfigs/" + encodeURIComponent(org);
  const query = useQuery({
    queryKey: ["google-sheet-configs", org, localStorage.getItem("user_id")],
    enabled: enabled && !!org,
    queryFn: async (): Promise<Directory> => (await fetchGet(endpoint)).data,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const byId = new Map(query.data?.configs.map((c) => [c.venue_id, c]));
  const base = byId.get(0);
  const ready = enabled && !!query.data && !query.isError;
  const open = (id: number, name: string) => select({ id, org, name });
  function cell(id: number, name: string) {
    if (!ready)
      return query.isError ? (
        <Button size="small" type="link" onClick={() => query.refetch()}>
          {t("加载失败，重试")}
        </Button>
      ) : (
        "—"
      );
    const cfg = byId.get(id);
    const status = (key: "fault_sync_mode" | "event_sync_mode") => {
      const mode = cfg?.[key] ?? 3;
      const effective = effectiveMode(key, cfg, base);
      const labels = key === "fault_sync_mode" ? faultLabels : eventLabels;
      return {
        label: t(labels[effective ?? 3]),
        detail: effective == null ? t("未配置") : (mode === 3 ? t("继承") + " · " : "") + t(modes[effective]),
      };
    };
    const fault = status("fault_sync_mode");
    const event = status("event_sync_mode");
    const details = (cfg || base) && (
      <>
        <div>
          {t("故障统计")} · {fault.detail}
        </div>
        <div>
          {t("事件日志")} · {event.detail}
        </div>
      </>
    );
    const link =
      cfg?.sheet_url || ((!cfg || cfg.fault_sync_mode === 3 || cfg.event_sync_mode === 3) && base?.sheet_url);
    return (
      <div className="flex items-center gap-2">
        <Tooltip title={details} trigger={["hover", "focus"]}>
          <Button
            type="link"
            size="small"
            className="!px-0"
            onClick={() => open(id, name)}
            aria-label={t("配置 Google 表格") + " " + name}
          >
            <span className="whitespace-nowrap text-xs">
              {cfg || base ? `${fault.label} · ${event.label}` : t("配置表格")}
            </span>
          </Button>
        </Tooltip>
        {link && validLink.test(link) && (
          <Tooltip title={t("打开 Google 表格")}>
            <Button
              type="text"
              size="small"
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              icon={<LinkOutlined />}
              aria-label={t("打开 Google 表格")}
            />
          </Tooltip>
        )}
      </div>
    );
  }
  return {
    query,
    cell,
    toolbar: enabled && query.data?.can_edit_default && (
      <Button icon={<FileExcelOutlined />} disabled={!ready} onClick={() => open(0, t("组织默认表"))}>
        {t("组织默认表")}
      </Button>
    ),
    modal: ready && target?.org === org && (
      <SheetEditor
        key={`${target.org}-${target.id}`}
        target={target}
        config={byId.get(target.id)}
        base={base}
        endpoint={endpoint}
        canManage={canManage}
        close={() => select(undefined)}
      />
    ),
  };
}
