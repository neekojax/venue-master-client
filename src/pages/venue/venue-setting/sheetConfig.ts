export type Config = {
  id: number;
  venue_id: number;
  sheet_url: string;
  fault_sync_mode: number;
  event_sync_mode: number;
};

export type Target = { org: string; id: number; name: string };
export const modes = ["关闭同步", "定时同步", "仅手动同步", "继承组织默认"];
export const validLink =
  /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/[\w-]+(?:\/(?:edit|view|preview|copy)?)?\/?(?:[?#]\S*)?$/i;

export type SyncKind = "fault" | "event";
export type SyncResult = {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  failed_dates?: string[];
};

export function effectiveMode(key: "fault_sync_mode" | "event_sync_mode", config?: Config, base?: Config) {
  const mode = config?.[key] ?? 3;
  return mode === 3 ? base?.[key] : mode;
}

export function canSync(mode?: number) {
  return mode === 1 || mode === 2;
}
