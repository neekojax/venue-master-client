// 菜单、面包屑和内容区共用同一个目录。键也是原有收藏链接中的 tab 参数。
export const adminSections = {
  principals: "用户管理",
  roles: "角色管理",
  routes: "菜单管理",
  permissions: "功能权限",
  endpoints: "接口管理",
  overview: "权限总览",
} as const;

export type AdminSection = keyof typeof adminSections;

export function adminSection(tab: string | null): AdminSection {
  return tab && Object.prototype.hasOwnProperty.call(adminSections, tab)
    ? (tab as AdminSection)
    : "principals";
}

// 用当前组织的权限决定进入平台管理还是组织审计视图。
export function userManagementMode(allows: (key: string) => boolean) {
  if (allows("system:all")) return "platform";
  if (allows("audit:read")) return "audit";
  return allows("authz:read") ? "platform" : "none";
}
