import { useEffect, useState } from "react";
import { useMediaQuery } from "react-responsive";
import { Link, matchPath, Outlet, useLocation } from "react-router-dom";
import { MenuFoldOutlined, MenuUnfoldOutlined } from "@ant-design/icons";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Flex, Layout, Result, Spin } from "antd";
import { AppHelmet } from "@/components/helmet";
import LanguageSwitch from "@/components/language-switch";
import Breadcrumb from "./components/bread-crumb";
import Content from "./components/main-content";
import NetworkEfficiencyCard from "./components/NetworkEfficiencyCard.tsx";
import SiderBar from "./components/sider-bar";
import UserAvatar from "./components/user-avatar";
import { ROUTE_PATHS } from "@/constants/common";
import { organizationPermissionQuery } from "@/hooks/use-organization-permissions";
import useAuthRedirect from "@/hooks/useAuthRedirect.ts";
import { setCollapsed, useSelector, useSettingsStore } from "@/stores";
import { setPoolType } from "@/stores"; // 引入自定义选择器

import PoolTypeSelect from "@/layouts/components/pool-type-select.tsx";
import { t } from "@/locales";
import { LegacyReviewLink, ReviewBell } from "@/pages/reviews/notification-bell";
import { CoolingLoading } from "@/pages/venue/water-cooling/CoolingLoading";

export default function MainLayout() {
  useAuthRedirect();
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  // const [suanlilv, setSuanlilv] = useState<number>(0);
  const [suanlilv, setSuanlilv] = useState<any>({});
  const { collapsed } = useSettingsStore(useSelector(["collapsed"]));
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

  // 设置header阴影
  useEffect(() => {
    // 初始从 localStorage 读取
    const localData = localStorage.getItem("suanlilv");
    if (localData) {
      setSuanlilv(JSON.parse(localData));
    }

    const handleScroll = () => {
      const scrollTop = document.scrollingElement?.scrollTop || document.body.scrollTop;
      const className = "shadow-[0_6px_10px_-10px_rgba(0,0,0,0.3)]";
      if (scrollTop > 0) {
        document.getElementById("app-header-bar")?.classList.add(className);
      } else {
        document.getElementById("app-header-bar")?.classList.remove(className);
      }
    };
    window.addEventListener("scroll", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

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

  return (
    <>
      <AppHelmet />
      <Layout>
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
            className="flex items-center sticky top-0 z-[999] pl-0 bg-white dark:bg-[#001529]"
          >
            {!showNavigation ? (
              <UserAvatar standalone />
            ) : isMobile ? (
              // 手机端按钮
              <Button
                type="text"
                icon={isSidebarVisible ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => setIsSidebarVisible(!isSidebarVisible)} // 切换 SiderBar 状态
                className="mr-2"
              />
            ) : (
              // 电脑端按钮
              <Button
                type="text"
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => {
                  setCollapsed(!collapsed); // 切换 collapsed 状态
                }}
                className="mr-2"
              />
            )}
            {showNavigation && <Breadcrumb />}
            <Flex gap={12} className="ml-auto items-center">
              {/*<CustomSkin />*/}
              {/*<ThemeSwitch />*/}
              {/* <NetworkEfficiencyCard value={12345} /> */}
              {showNavigation && (
                <>
                  <NetworkEfficiencyCard
                    title={t("昨日全网产出效率：")}
                    value={suanlilv?.BTCNetworkPerEPower}
                    unit="BTC/EH"
                  />
                  <PoolTypeSelect />
                </>
              )}
              {actor && <ReviewBell key={notificationScope} actor={actor} organization={poolType || ""} />}
              <LanguageSwitch />
            </Flex>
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
