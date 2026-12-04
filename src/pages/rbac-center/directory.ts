import type { AuthzPrincipal } from "./api";

export function matchesPerson(person: AuthzPrincipal, keyword: string) {
  const term = keyword.trim().toLowerCase();
  return [person.nickname, person.name, person.email].some((field) =>
    (field || "").toLowerCase().includes(term),
  );
}

// 与服务端 ActiveAssignments 一致，实名账号在有有效岗位的具体组织内派生基础用户。
export function memberScopes(person: AuthzPrincipal, role: string, enabledRoles: Set<string>): string[] {
  if (person.status !== 1 || !enabledRoles.has(role)) return [];
  const result = new Set<string>();
  for (const grant of person.assignments || []) {
    if (grant.enabled !== 1 || !enabledRoles.has(grant.role_template_id)) continue;
    if (
      grant.role_template_id === role ||
      (role === "basic-user" &&
        person.principal_type === "user" &&
        !person.service_principal_id &&
        grant.domain !== "*")
    ) {
      result.add(grant.domain);
    }
  }
  return result.has("*") ? ["*"] : [...result].sort();
}
