import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Alert, Card, message, Result, Spin, Tabs } from "antd";
import { adminSection, adminSections, userManagementMode } from "./admin-navigation";
import {
  type AuthzDomain,
  type AuthzOptions,
  type AuthzPermission,
  type AuthzRoleTemplate,
  fetchAuthzDomains,
  fetchAuthzOptions,
  fetchPermissions,
  fetchRoleTemplates,
} from "./api";
import { auditReader, fetchAuditCatalog } from "./audit-reader";
import { AuthzPageProvider, defaultOptions, platformReader } from "./context";
import EndpointsTab from "./endpoints-tab";
import OverviewTab from "./overview-tab";
import PermissionsTab from "./permissions-tab";
import PrincipalsTab from "./principals-tab";
import RolesTab from "./roles-tab";
import RoutesTab from "./routes-tab";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import { useSettingsStore } from "@/stores";

import "./index.css";

import { fetchPost } from "@/helper/fetchHelper";
import { t } from "@/locales";
import { useSubmissionReceipt } from "@/pages/reviews/my-submissions";

export default function RbacCenterPage() {
  const { organization, allows, isPending, error } = useOrganizationPermissions();
  if (isPending) return <Spin className="m-6" />;
  if (error) return <Alert type="error" showIcon message={error.message} />;
  const mode = userManagementMode(allows);
  if (mode === "none") return <Result status="403" title="无权查看当前组织的权限管理" />;
  if (mode === "audit") {
    return (
      <AuditPermissions key={organization} organization={organization} canExport={allows("audit:export")} />
    );
  }
  return (
    <PlatformPermissions
      key={organization}
      organization={organization}
      canManage={allows("authz:manage")}
      isSuperAdmin={allows("system:all")}
    />
  );
}

function AuditPermissions({ organization, canExport }: { organization: string; canExport: boolean }) {
  const [messageApi, contextHolder] = message.useMessage();
  const actor = localStorage.getItem("user_id");
  const catalog = useQuery({
    queryKey: ["audit-directory", actor, organization],
    queryFn: ({ signal }) => fetchAuditCatalog(organization, false, signal),
  });
  const data = catalog.data;
  const reader = useMemo(() => data && auditReader(data), [data]);
  if (catalog.isError) return <Alert type="error" showIcon message={catalog.error.message} />;
  if (!data || !reader) return <Spin className="m-6" />;
  const refresh = async () => {
    await catalog.refetch();
  };
  const checkScope = () => {
    if (organization !== useSettingsStore.getState().poolType || actor !== localStorage.getItem("user_id")) {
      throw new Error("账号或组织已切换，请重新导出");
    }
  };
  const authorizeExport = async () => {
    checkScope();
    if (!canExport) throw new Error("没有当前组织的下载权限");
    // 导出前由服务器重新鉴权、记录日志并核对快照，避免下载已被撤销的授权数据。
    const current = await fetchAuditCatalog(organization, true);
    checkScope();
    if (current.revision !== data.revision) {
      await refresh();
      const reason = "组织权限已更新，请按最新数据重新导出";
      messageApi.warning(reason);
      throw new Error(reason);
    }
  };
  return (
    <AuthzPageProvider
      value={{
        reader,
        canManage: false,
        canExport,
        audit: { organization, refresh, authorizeExport },
        options: {
          ...defaultOptions,
          domain_resolvers: [...new Set((data.endpoints ?? []).map((e) => e.domain_resolver))].sort(),
        },
        domains: [{ code: organization, name: organization, wildcard: false }],
        roles: data.roles ?? [],
        permissions: data.permissions,
        publishSuccess: () => {},
        refreshMetadata: refresh,
      }}
    >
      {contextHolder}
      <DirectoryVisit organization={organization} mode="audit" />
      <DirectoryPanels key={data.revision} isSuperAdmin={false} />
    </AuthzPageProvider>
  );
}

function PlatformPermissions({
  organization,
  canManage,
  isSuperAdmin,
}: {
  organization: string;
  canManage: boolean;
  isSuperAdmin: boolean;
}) {
  const showReceipt = useSubmissionReceipt("PLATFORM");
  const [messageApi, contextHolder] = message.useMessage();
  const [loading, setLoading] = useState(true);
  const [options, setOptions] = useState<AuthzOptions>(defaultOptions);
  const [domains, setDomains] = useState<AuthzDomain[]>([]);
  const [roles, setRoles] = useState<AuthzRoleTemplate[]>([]);
  const [permissions, setPermissions] = useState<AuthzPermission[]>([]);

  const refreshMetadata = useCallback(async () => {
    const [optionData, domainData, roleData, permissionData] = await Promise.all([
      fetchAuthzOptions(),
      fetchAuthzDomains(),
      fetchRoleTemplates({ page: 1, page_size: 200, status: 1 }),
      fetchPermissions({ page: 1, page_size: 200, status: 1 }),
    ]);
    setOptions(optionData || defaultOptions);
    setDomains(domainData || []);
    setRoles(roleData.list || []);
    setPermissions(permissionData.list || []);
  }, []);

  const initialize = useCallback(async () => {
    setLoading(true);
    try {
      await refreshMetadata();
    } catch (error: any) {
      messageApi.error(error.message || "加载权限管理信息失败");
    } finally {
      setLoading(false);
    }
  }, [messageApi, refreshMetadata]);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  const publishSuccess = useCallback(
    (_version?: number, reviewId?: number) => {
      if (reviewId) {
        showReceipt(reviewId);
        return;
      }
      messageApi.success("权限配置已保存，最多约 30 秒生效");
    },
    [messageApi, showReceipt],
  );

  const contextValue = useMemo(
    () => ({
      reader: platformReader,
      canExport: true,
      canManage,
      options,
      domains,
      roles,
      permissions,
      publishSuccess,
      refreshMetadata,
    }),
    [canManage, domains, options, permissions, publishSuccess, refreshMetadata, roles],
  );

  if (loading) {
    return (
      <div style={{ minHeight: 420, display: "grid", placeItems: "center" }}>
        {contextHolder}
        <Spin size="large" tip="加载权限配置..." />
      </div>
    );
  }

  return (
    <AuthzPageProvider value={contextValue}>
      {contextHolder}
      <DirectoryVisit organization={organization} mode="platform" />
      <DirectoryPanels isSuperAdmin={isSuperAdmin} />
    </AuthzPageProvider>
  );
}

// Kept outside the data-revision key so refreshing the catalog is not a second page visit.
function DirectoryVisit({ organization, mode }: { organization: string; mode: "audit" | "platform" }) {
  const [params] = useSearchParams();
  const section = adminSection(params.get("tab"));
  const org = encodeURIComponent(organization);
  const url =
    mode === "audit" ? `/audit/${org}/page-visits/${section}` : `/authz/page-visits/${org}/${section}`;
  const lastVisit = useRef("");
  useEffect(() => {
    if (lastVisit.current === url) return;
    lastVisit.current = url;
    void fetchPost(url, {}).catch(() => message.error("页面访问记录失败，请刷新重试"));
  }, [url]);
  return null;
}

function DirectoryPanels({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [searchParams] = useSearchParams();
  const activeKey = adminSection(searchParams.get("tab"));
  const panels = {
    principals: <PrincipalsTab isSuperAdmin={isSuperAdmin} />,
    roles: <RolesTab />,
    routes: <RoutesTab />,
    permissions: <PermissionsTab />,
    endpoints: <EndpointsTab key={searchParams.get("permission") || "all"} />,
    overview: <OverviewTab />,
  };
  const items = (Object.keys(panels) as Array<keyof typeof panels>).map((key) => ({
    key,
    label: t(adminSections[key]),
    children: panels[key],
  }));

  return (
    <div className="authz-page">
      <Card className="authz-main-card">
        <Tabs activeKey={activeKey} items={items} renderTabBar={() => <></>} destroyInactiveTabPane={false} />
      </Card>
    </div>
  );
}
