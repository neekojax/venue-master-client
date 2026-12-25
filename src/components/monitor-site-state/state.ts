import type { QueryStatus } from "@tanstack/react-query";

// 只有所有相关请求都成功且没有可展示的内容时，才能断定当前组织没有可监控场地。
export function monitorSiteState(hasContent: boolean, ...statuses: QueryStatus[]) {
  if (hasContent) return "ready";
  if (statuses.includes("pending")) return "loading";
  if (statuses.includes("error")) return "error";
  return "empty";
}
