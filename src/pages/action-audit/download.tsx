import { useEffect, useRef, useState } from "react";
import { Button, message } from "antd";
import { Download } from "lucide-react";
import dayjs from "dayjs";
import { saveAs } from "file-saver";
import { fetchGet } from "@/helper/fetchHelper";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";

export function DownloadActionLogs({ filters }: { filters: Record<string, unknown> }) {
  const { organization, allows } = useOrganizationPermissions();
  const current = useRef<AbortController>();
  const [busy, setBusy] = useState(false);
  useEffect(() => () => current.current?.abort(), [organization]);
  async function download() {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    try {
      const res = await fetchGet("action-audit/export", { ...filters, organization }, {
        signal: controller.signal, responseType: "blob", paramsSerializer: { indexes: null },
      });
      const blob: Blob = res.data;
      if (blob.type.split(";")[0] !== "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
        const error = await blob.text();
        let reason = "下载操作日志失败";
        if (blob.type.includes("json")) reason = JSON.parse(error).message || reason;
        throw new Error(reason);
      }
      if (!controller.signal.aborted) saveAs(blob, `操作日志-${organization}-${dayjs().format("YYYYMMDD-HHmmss")}.xlsx`);
    } catch (err) {
      if (!controller.signal.aborted) message.error(err instanceof Error ? err.message : "下载操作日志失败");
    } finally {
      current.current = undefined;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  if (!allows("audit:export")) return null;
  return <Button icon={<Download size={15} />} loading={busy} onClick={download}>下载 Excel</Button>;
}
