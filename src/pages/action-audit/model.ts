import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchGet } from "@/helper/fetchHelper";
import { useSettingsStore } from "@/stores";

export type Group = {
  actor: string;
  actor_name: string;
  actor_email?: string;
  source_ips?: string[];
  action_id: string;
  kind: string;
  operation_category: string;
  page: string;
  started_at: string;
  operation: string;
  description?: string;
  requests: number;
  failed: number;
};

export type ApiRequest = {
  request_id: string;
  domain?: string;
  operation: string;
  route: string;
  method: string;
  status: number;
  success: boolean;
  started_at: string;
  duration_ms: number;
  change_count?: number;
  change_note?: string;
};

export type Change = {
  id: number;
  actor: string;
  object_type: string;
  object_id: string;
  object_label?: string;
  person_fields?: Record<string, { old?: unknown; new?: unknown }>;
  action: string;
  fields: Record<string, { old?: unknown; new?: unknown }> | null;
};

type Page<T> = { items: T[] | null; total: number };

export const kinds: Record<string, string> = {
  page: "页面访问",
  filter: "手动筛选",
  manual: "手动操作",
  download: "下载",
  login: "登录",
  request: "独立请求",
};

export const operationCategories: Record<string, string> = {
  view: "查看类",
  change: "变更类",
  export: "导出类",
  auth: "登录与认证",
};

export function actorLabel(group: Group) {
  if (group.actor.startsWith("user:")) {
    const id = group.actor.slice(5);
    return (
      (group.actor_name &&
      group.actor_name !== group.actor &&
      group.actor_name !== id
        ? group.actor_name
        : group.actor_email) || "未知用户"
    );
  }
  return (
    group.actor_name ||
    (group.actor === "anonymous" ? "匿名访问" : group.actor) ||
    "未知账号"
  );
}

export type OperationOption = { name: string; category: string };

function useAuditPageOptions<T>(path: string) {
  const organization = useSettingsStore((s) => s.poolType);
  const viewer = localStorage.getItem("user_id");
  return (params: Record<string, unknown>) => {
    const scopedParams = { ...params, organization };
    return queryOptions({
      queryKey: ["action-audit", viewer, path, scopedParams],
      queryFn: async ({ signal }) => {
        const res = await fetchGet(path, scopedParams, { signal, paramsSerializer: { indexes: null } });
        return res.data as Page<T>;
      },
    });
  };
}

export function useAuditPage<T>(
  path: string,
  params: Record<string, unknown>,
  options?: { enabled?: boolean; staleTime?: number },
) {
  const pageOptions = useAuditPageOptions<T>(path);
  return useQuery({ ...pageOptions(params), ...options });
}

export function useActionChangeSources(group: Group) {
  const client = useQueryClient();
  const pageOptions = useAuditPageOptions<ApiRequest>(`action-audit/groups/${encodeURIComponent(group.action_id)}`);
  return useQuery({
    queryKey: [...pageOptions({ actor: group.actor }).queryKey, "change-sources"],
    queryFn: async ({ signal }) => {
      const sources = new Map<string, ApiRequest>();
      // The write may appear after a full page of accompanying reads.
      for (let page = 1; ; page++) {
        signal.throwIfAborted();
        const data = await client.fetchQuery(pageOptions({ actor: group.actor, page }));
        for (const request of data.items ?? []) {
          if (request.change_count !== 0 || request.change_note) sources.set(request.request_id, request);
        }
        if (!data.items?.length || page * 50 >= data.total) return [...sources.values()];
      }
    },
  });
}
