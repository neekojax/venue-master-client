import { noTime, periods } from "./time-filter";
import { kinds } from "./model";
import type { OperationPath } from "./operation-tree";

export const emptyFilters = { ...noTime, kind: "", operation: "", actor: "", source_ip: "", action_id: "" };

export type AuditFilters = {
  operationType: string;
  operationSelection: OperationPath[];
  filters: typeof emptyFilters;
};

export const defaultAuditFilters: AuditFilters = {
  operationType: "",
  operationSelection: [],
  filters: emptyFilters,
};

function isOperationPath(value: unknown): value is OperationPath {
  return Array.isArray(value) && value.length >= 1 && value.length <= 3 &&
    (value[0] === "view" || value[0] === "change") &&
    value.every((part) => typeof part === "string" && part.trim().length > 0);
}

export function readAuditFilters(key: string | null): AuditFilters {
  if (!key) return defaultAuditFilters;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultAuditFilters;
    const saved = JSON.parse(raw);
    const operationType = saved?.operationType === "view" || saved?.operationType === "change"
      ? saved.operationType : "";
    const operations: unknown[] = Array.isArray(saved?.operationSelection) ? saved.operationSelection : [];
    const filters = { ...emptyFilters };
    for (const name of Object.keys(filters) as (keyof typeof filters)[]) {
      const value = saved?.filters?.[name];
      if (typeof value === "string") filters[name] = value.trim();
    }
    if (!Object.prototype.hasOwnProperty.call(kinds, filters.kind)) filters.kind = "";
    if (!Object.prototype.hasOwnProperty.call(periods, filters.period)) filters.period = "";
    for (const bound of ["start_time", "end_time"] as const) {
      if (filters.period || !Number.isFinite(Date.parse(filters[bound]))) filters[bound] = "";
    }
    return {
      operationType,
      operationSelection: operations.filter(isOperationPath).filter(([type]) => !operationType || type === operationType),
      filters,
    };
  } catch {
    return defaultAuditFilters;
  }
}

export function saveAuditFilters(key: string | null, next: AuditFilters) {
  if (!key) return;
  try {
    if (next.operationType || next.operationSelection.length || Object.values(next.filters).some(Boolean)) {
      localStorage.setItem(key, JSON.stringify(next));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // 浏览器存储不可用时仍可在当前页面筛选。
  }
}
