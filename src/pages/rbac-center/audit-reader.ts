import type {
  AuthzEndpoint,
  AuthzPermission,
  AuthzPrincipal,
  AuthzRoleTemplate,
  FrontendRequirement,
  FrontendRoute,
} from "./api";
import type { DirectoryReader } from "./context";
import { routeRequirementsSatisfied } from "./route-catalog";

import { fetchGet } from "@/helper/fetchHelper";

interface AuditCatalog {
  organization: string;
  revision: string;
  policy_version: number;
  people: AuthzPrincipal[] | null;
  roles: AuthzRoleTemplate[] | null;
  permissions: AuthzPermission[];
  routes: FrontendRoute[];
  endpoints: AuthzEndpoint[] | null;
  requirements: FrontendRequirement[];
  role_keys: Record<string, string[] | null>;
  role_pages: Record<string, number[]>;
}

export async function fetchAuditCatalog(
  org: string,
  download: boolean,
  signal?: AbortSignal,
): Promise<AuditCatalog> {
  const path = `/audit/${encodeURIComponent(org)}/${download ? "export" : "evidence"}`;
  const { data } = await fetchGet(path, { kind: "permissions", view: "catalog" }, { signal });
  if (data?.organization !== org || !data.revision) throw new Error("未取得当前组织的权限目录");
  return data;
}

type Query = Record<string, unknown>;
function pageOf<T extends object>(rows: T[], query: Query, searchable: (keyof T)[]) {
  const { page = 1, page_size = rows.length || 20, keyword, ...filters } = query;
  const term = String(keyword ?? "")
    .trim()
    .toLowerCase();
  const list = rows.filter(
    (row) =>
      (!term || searchable.some((field) => String(row[field]).toLowerCase().includes(term))) &&
      Object.entries(filters).every(
        ([field, value]) => value == null || value === "" || String(row[field as keyof T]) === String(value),
      ),
  );
  const size = Math.max(1, Number(page_size));
  const start = (Number(page) - 1) * size;
  return { list: list.slice(start, start + size), total: list.length, page: Number(page), page_size: size };
}

// 服务端已经裁剪了组织范围。各页在同一份快照上做筛选、翻页与人员预览。
export function auditReader(catalog: AuditCatalog): DirectoryReader {
  const { organization, roles, permissions, routes, requirements, role_keys, role_pages } = catalog;
  const people = catalog.people ?? [];
  const keysFor = (id: string) => role_keys[id] ?? [];
  return {
    async fetchPrincipals({ page, page_size, scope_domain }) {
      if (scope_domain !== organization) throw new Error("请选择当前组织");
      return pageOf(people, { page, page_size }, []);
    },
    async fetchPrincipalAuthorization(type, id, scope) {
      const person = people.find((p) => p.principal_id === id && p.principal_type === type);
      if (!person || scope !== organization) throw new Error("当前组织没有该人员的生效授权");
      const roles = person.assignments.map((a) => a.role_template_id);
      const keys = [...new Set(roles.flatMap(keysFor))].filter(
        (key) => !person.service_principal_id || key !== "miner-agent-monitor:manage",
      );
      const pages = new Set(roles.flatMap((role) => role_pages[role] ?? []));
      return {
        scope_domain: organization,
        policy_version: catalog.policy_version,
        assignments: person.assignments,
        permissions: keys,
        domains: { [organization]: keys },
        frontend_routes: person.service_principal_id ? [] : routes.filter((route) => pages.has(route.id)),
      };
    },
    async fetchRoleTemplates(query) {
      const page = pageOf(roles ?? [], query, ["name", "id", "description"]);
      return { ...page, permissions: Object.fromEntries(page.list.map((r) => [r.id, keysFor(r.id)])) };
    },
    async fetchRoleAccess(id) {
      const role = roles?.find((role) => role.id === id);
      if (!role) throw new Error("当前组织没有该角色的生效授权");
      const keys = keysFor(id);
      const all = keys.includes("system:all");
      const granted = permissions.filter((p) => all || keys.includes(p.permission_key));
      const pageIds = role_pages[id] ?? [];
      const grantedKeys = new Set(granted.map((p) => p.permission_key));
      return {
        role,
        permissions: granted.map((p) => ({ ...p, granted: true })),
        permission_keys: granted.map((p) => p.permission_key),
        frontend_route_ids: pageIds,
        frontend_routes: routes
          .filter((r) => pageIds.includes(r.id))
          .map((route) => {
            const rules = requirements.filter((req) => req.frontend_route_id === route.id);
            return {
              ...route,
              granted: true,
              requirements: rules,
              configurable:
                !all &&
                route.route_type !== "navigation" &&
                !rules.some((r) => r.requirement_type === "authenticated"),
              requirements_satisfied: all || routeRequirementsSatisfied({ requirements: rules }, grantedKeys),
            };
          }),
        policy_version: catalog.policy_version,
      };
    },
    async fetchPermissions(query) {
      return pageOf(permissions, query, ["permission_key", "name", "resource", "description"]);
    },
    async fetchPermission(key) {
      const item = permissions.find((p) => p.permission_key === key);
      if (!item) throw new Error("当前组织没有该功能权限");
      return item;
    },
    async fetchFrontendRoutes(query) {
      const page = pageOf(routes, query, ["name", "path"]);
      const ids = new Set(page.list.map((r) => r.id));
      return { ...page, requirements: requirements.filter((req) => ids.has(req.frontend_route_id)) };
    },
    async fetchEndpoints(query) {
      return pageOf(catalog.endpoints ?? [], query, [
        "method",
        "path_pattern",
        "permission_key",
        "domain_resolver",
      ]);
    },
  };
}
