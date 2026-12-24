import { type CSSProperties, useEffect, useState } from "react";
import { useMediaQuery } from "react-responsive";
import { Link, matchPath, Outlet, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Layout, Result, Spin } from "antd";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AppHelmet } from "@/components/helmet";
import LanguageSwitch from "@/components/language-switch";
import Breadcrumb from "./components/bread-crumb";
import Content from "./components/main-content";
import NetworkEfficiencyCard from "./components/NetworkEfficiencyCard.tsx";
import SiderBar from "./components/sider-bar";
import UserAvatar from "./components/user-avatar";
import { APP_HEADER_HEIGHT, ROUTE_PATHS } from "@/constants/common";
import { organizationPermissionQuery } from "@/hooks/use-organization-permissions";
import useAuthRedirect from "@/hooks/useAuthRedirect.ts";
import { setCollapsed, setPoolType, useSelector, useSettingsStore } from "@/stores";

import styles from "./components/header.module.css";

import PoolTypeSelect from "@/layouts/components/pool-type-select.tsx";
import { t } from "@/locales";
import { LegacyReviewLink, ReviewBell } from "@/pages/reviews/notification-bell";
import { CoolingLoading } from "@/pages/venue/water-cooling/CoolingLoading";

export default function MainLayout() {
  useAuthRedirect();
  const { poolType, collapsed } = useSettingsStore(useSelector(["poolType", "collapsed"]));
  const [isSidebarVisible, setIsSidebarVisible] = useState(false); // 状态管理 SiderBar 显示与否
  const showNavigation = localStorage.getItem("user_access_level") !== "special";
  const isMobile = useMediaQuery({ query: "(max-width: 768px)" });
  const location = useLocation();
  const actor = localStorage.getItem("user_id") ?? "";
  const notificationScope = actor + "|" + poolType;
  const scopeKey = notificationScope + "|" + location.pathname;
  const queryClient = useQueryClient();
  const [gate, setGate] = useState({ scope: "", allowed: false });
  useEffect(() => {
    if (isMobile) {
      setIsSidebarVisible(false); // 手机端默认关闭 SiderBar
    } else {
      setIsSidebarVisible(true); // 电脑端默认显示 SiderBar
    }
  }, [isMobile]);

  useEffect(() => {
    // 每次路由变化都会调用
    let active = true;
    const verify = async () => {
      try {
        // Always verify the route on entry. The page permission hook can then
        // consume this exact authorization response for the same user and domain.
        const res = await queryClient.fetchQuery({
          ...organizationPermissionQuery(poolType, actor || null),
          staleTime: 0,
        });
        if (!active) return;
        const data = res?.data ?? {};
        const domainMap = (data as any)?.domains;
        const organizations: string[] =
          domainMap && typeof domainMap === "object" ? Object.keys(domainMap) : [];
        const assignments: any[] = Array.isArray((data as any)?.assignments) ? (data as any).assignments : [];
        const permissionKeys: string[] = Array.isArray(domainMap?.[poolType]) ? domainMap[poolType] : [];
        const frontendRouteItems: any[] = Array.isArray((data as any)?.frontend_routes)
          ? (data as any).frontend_routes
          : [];
        const orgRoutes: string[] | undefined = (data as any)?.routes_by_domain
          ? ((data as any).routes_by_domain[poolType] ?? [])
          : undefined;
        const frontend_routes = frontendRouteItems
          .map((item: any) => (typeof item === "string" ? item : item?.path))
          .filter(
            (path: any) =>
              typeof path === "string" && path.length > 0 && (!orgRoutes || orgRoutes.includes(path)),
          )
          .join(",");
        const catalog: string[] = (data as any)?.catalog_paths ?? [];
        const registered = catalog.some((path) => matchPath(path, location.pathname));
        const allowed =
          !registered ||
          frontend_routes.split(",").some((path) => !!path && matchPath(path, location.pathname));
        setGate({ scope: scopeKey, allowed });
        const access_level = assignments
          .map((item: any) => item?.role_template_id)
          .filter((id: any) => typeof id === "string" && id.length > 0)
          .join(",");
        const apiPermissions: any[] = [];
        const api_permissions_paths = "";
        // console.log(" poolType", poolType);
        // console.log("organizations", organizations);
        // console.log("poolType", poolType);
        // console.log(" organizations.indexOf(poolType)", organizations.indexOf(poolType));
        if (organizations.indexOf(poolType) == -1 || !JSON.stringify(organizations).includes(poolType)) {
          // console.log("organizations", organizations);
          // console.log("poolType", poolType);
          // localStorage.setItem("poolType", organizations[0]);
          if (organizations.length) setPoolType(organizations[0] === "CANGO" ? "CANG" : organizations[0]);
        }
        localStorage.setItem("api_permissions", JSON.stringify(apiPermissions));
        localStorage.setItem("api_permissions_paths", api_permissions_paths);
        localStorage.setItem("authz_permissions", permissionKeys.join(","));
        localStorage.setItem("authz_policy_version", String((data as any)?.policy_version ?? ""));
        localStorage.setItem("groups", JSON.stringify(organizations));

        // localStorge.setItem("access_level", access_level);
        // if(permissionIdString=="role-venue-ops"){
        //   window.location.href = "/login";
        // }
        // 输出并保存，便于后续使用
        // console.log('permissionIdString', permissionIdString);
        try {
          localStorage.setItem("permission_ids", access_level);
          localStorage.setItem("permission_routes", frontend_routes);
          // 广播权限变更事件，便于侧边栏等组件实时响应
          window.dispatchEvent(
            new CustomEvent("permission_ids_updated", {
              detail: {
                groups: organizations,
                permission_ids: access_level,
                access_level,
                frontend_routes,
                api_permissions_paths,
                authz_permissions: permissionKeys.join(","),
              },
            }),
          );
        } catch (err) {
          console.log("权限广播error", err);
        }
      } catch (err) {
        if (active) setGate({ scope: scopeKey, allowed: false });
        console.error(err);
      }
    };
    verify();
    return () => {
      active = false;
    };
  }, [actor, location.pathname, poolType, queryClient, scopeKey]); // 路径变化触发

  // Keep the same login and page-permission checks for the standalone monitor.
  if (matchPath(ROUTE_PATHS.waterCooling, location.pathname)) {
    return (
      <>
        <AppHelmet />
        {gate.scope !== scopeKey ? (
          <CoolingLoading />
        ) : gate.allowed ? (
          <Outlet key={poolType} />
        ) : (
          <Result
            status="403"
            title="无权访问此页面"
            subTitle="请检查当前组织和岗位授权。"
            extra={
              <Link to={ROUTE_PATHS.landing} replace>
                {t("返回运营系统")}
              </Link>
            }
          />
        )}
      </>
    );
  }

  const sidebarExpanded = isMobile ? isSidebarVisible : !collapsed;
  const SidebarIcon = sidebarExpanded ? PanelLeftClose : PanelLeftOpen;
  const toggleLabel = sidebarExpanded ? t("收起侧栏") : t("展开侧栏");

  return (
    <>
      <AppHelmet />
      <Layout style={{ "--app-header-height": `${APP_HEADER_HEIGHT}px` } as CSSProperties}>
        {/* 窄屏隐藏侧栏时保留个人中心挂载，登录后的邮箱验证仍可弹出。 */}
        {showNavigation && (
          <SiderBar
            visible={isSidebarVisible}
            onProfileAction={isMobile ? () => setIsSidebarVisible(false) : undefined}
          />
        )}
        <Layout>
          <Layout.Header
            id="app-header-bar"
            className={styles.bar}
            data-menu-open={isMobile && isSidebarVisible}
          >
            {showNavigation ? (
              <>
                <button
                  type="button"
                  className={styles.control}
                  title={toggleLabel}
                  aria-label={toggleLabel}
                  aria-expanded={sidebarExpanded}
                  onClick={() =>
                    isMobile ? setIsSidebarVisible(!isSidebarVisible) : setCollapsed(!collapsed)
                  }
                >
                  <SidebarIcon size={19} strokeWidth={1.75} aria-hidden="true" />
                </button>
                <Breadcrumb />
              </>
            ) : (
              <UserAvatar standalone />
            )}
            <div className={styles.tools}>
              {showNavigation && <NetworkEfficiencyCard />}
              {showNavigation && <PoolTypeSelect />}
              {actor && <ReviewBell key={notificationScope} actor={actor} organization={poolType || ""} />}
              <LanguageSwitch />
            </div>
          </Layout.Header>
          {gate.scope !== scopeKey ? (
            <Spin className="m-8" />
          ) : gate.allowed ? (
            <Content key={poolType} />
          ) : (
            <Result status="403" title="无权访问此页面" subTitle="请检查当前组织和岗位授权。" />
          )}
          {actor && gate.scope === scopeKey && gate.allowed && <LegacyReviewLink />}
          {/* <div v-show="">
            检测到系统有新版本发布，请立即刷新页面！
            <Button
              type="primary"
              onClick={() => {
                location.reload();

              }}
            >
              立即刷新
            </Button>
          </div> */}
        </Layout>
      </Layout>
    </>
  );
}
