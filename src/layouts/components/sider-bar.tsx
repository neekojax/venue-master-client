import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, matchPath, useLocation, useNavigate } from "react-router-dom";
import { Layout, Menu, type MenuProps, Tooltip } from "antd";
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  ChartColumn,
  ChartNoAxesCombined,
  ClipboardCheck,
  Cpu,
  FileText,
  Gauge,
  History,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  MapPin,
  Network,
  Plug,
  ScrollText,
  ShieldCheck,
  ShieldUser,
  SlidersHorizontal,
  Thermometer,
  TriangleAlert,
  UserRoundCog,
  UsersRound,
  Waves,
  Wrench,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import logo from "../../../public/logo_middle.png";
import UserAvatar from "./user-avatar";
import { ROUTE_PATHS } from "@/constants/common";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import { useSelector, useSettingsStore } from "@/stores";

import styles from "./sider-bar.module.css";

import { t } from "@/locales";
import { adminSection, adminSections, userManagementMode } from "@/pages/rbac-center/admin-navigation";

// 只用于导航高亮，页面授权仍按实际访问的路由校验。
const detailMenus: [string, string][] = [
  [`${ROUTE_PATHS.farmMonitor}/*`, ROUTE_PATHS.farmMonitor],
  [ROUTE_PATHS.miningDetail(":venueId", ":poolId"), ROUTE_PATHS.miningSetting],
  [ROUTE_PATHS.recentSubAccountStatus(":venueType", ":poolId"), ROUTE_PATHS.miningHashRate],
  [ROUTE_PATHS.venueEnvironmentHistory(":venueId"), ROUTE_PATHS.venueEnvironment],
  [ROUTE_PATHS.miningSiteDetail(":venueId"), ROUTE_PATHS.venueSetting],
  [ROUTE_PATHS.eventLog, ROUTE_PATHS.eventAnalysis],
  [ROUTE_PATHS.eventHistory(":eventId"), ROUTE_PATHS.eventAnalysis],
  ["/venue/event-log-list/:venueId/:venueName", ROUTE_PATHS.eventAnalysis],
  [`${ROUTE_PATHS.dataSummary}/*`, ROUTE_PATHS.dataSummary],
  [ROUTE_PATHS.dailySnapshot, ROUTE_PATHS.dailyReport],
  [`${ROUTE_PATHS.dailyReportList(":venueId")}/:venueName`, ROUTE_PATHS.dailyReport],
  [ROUTE_PATHS.venueWeeklyReportDetail(":venueId"), ROUTE_PATHS.weekReport],
  [ROUTE_PATHS.statisticsDetail(":venueId"), ROUTE_PATHS.statistics],
  [`${ROUTE_PATHS.reviews}/:id`, ROUTE_PATHS.reviews],
  [ROUTE_PATHS.logsDetail(":id"), ROUTE_PATHS.logs],
  [ROUTE_PATHS.hashDetail, ROUTE_PATHS.landing],
  [ROUTE_PATHS.profitDetail, ROUTE_PATHS.landing],
  [ROUTE_PATHS.poolHashHistory("*"), ROUTE_PATHS.landing],
  [ROUTE_PATHS.poolProfitHistory("*"), ROUTE_PATHS.landing],
];

function sidebarKey(pathname: string) {
  return detailMenus.find(([pattern]) => matchPath(pattern, pathname))?.[1] ?? pathname.replace(/\/+$/, "");
}

function entry(key: string, label: string, Icon: LucideIcon, defaultValue = label) {
  return {
    key,
    label: t(label, { context: "nav", defaultValue }),
    icon: <Icon size={17} strokeWidth={1.75} aria-hidden="true" />,
  };
}

function buildSidebarItems(
  permissionIds: string,
  permissionRoutes: string,
  authzPermissions: string,
  poolType: string,
  canOpenUserManagement: boolean,
  canOpenCooling: boolean,
) {
  const isSuperAdmin =
    authzPermissions.split(",").some((permission) => permission.trim() === "system:all") ||
    permissionIds.split(",").some((role) => role.trim() === "system-super-admin");
  const routes = new Set(permissionRoutes.split(","));
  const canView = (key: string) => isSuperAdmin || routes.has(key);
  const items: NonNullable<MenuProps["items"]> = [];

  function addGroup(key: string, label: string, entries: ReturnType<typeof entry>[]) {
    const children = entries.filter((item) => canView(item.key));
    if (children.length) items.push({ type: "group", key, label: t(label, { context: "nav" }), children });
  }

  function addDivider(key: string, className?: string) {
    const last = items[items.length - 1];
    if (last && last.type !== "divider") items.push({ type: "divider", key, className });
  }

  if (canView(ROUTE_PATHS.mining)) {
    addGroup(ROUTE_PATHS.mining, "算力监控", [
      entry(ROUTE_PATHS.miningHashRate, "实时算力", Activity),
      entry(ROUTE_PATHS.farmMonitor, "矿机监控", Cpu),
      entry(ROUTE_PATHS.hashrateMonitor, "算力核对", ListChecks),
      entry(ROUTE_PATHS.faultMonitor, "故障机监控", TriangleAlert, "故障监控"),
      entry(ROUTE_PATHS.abnormalAnalysis, "异常数分析", ChartNoAxesCombined, "异常分析"),
      entry(ROUTE_PATHS.miningSetting, "账户列表", UsersRound),
      entry(ROUTE_PATHS.miningAgentSetting, "矿机代理设置", Network, "代理设置"),
      entry(ROUTE_PATHS.assetHashrateHistory, "资产变更历史", History, "资产历史"),
    ]);
  }

  if (canOpenCooling && canView(ROUTE_PATHS.waterCooling)) {
    addDivider("before-water-cooling", styles.coolingDivider);
    items.push(entry(ROUTE_PATHS.waterCooling, "水冷监控", Waves));
    addDivider("after-water-cooling", styles.coolingDivider);
  }

  if (canView(ROUTE_PATHS.venue)) {
    addGroup(ROUTE_PATHS.venue, "场地管理", [
      ...(poolType === "CANG" || poolType === "LN"
        ? [entry(ROUTE_PATHS.venueEnvironment, "场地环境", Thermometer)]
        : []),
      entry(ROUTE_PATHS.eventAnalysis, "事件日志", ScrollText),
      entry(ROUTE_PATHS.venueSetting, "场地列表", MapPin),
    ]);
  }

  if (canView(ROUTE_PATHS.report)) {
    addGroup(ROUTE_PATHS.report, "报表", [
      ...(poolType === "CANG" ? [entry(ROUTE_PATHS.dataSummary, "数据概览", LayoutDashboard)] : []),
      entry(ROUTE_PATHS.dailyReport, "运营日报", CalendarDays),
      ...(poolType !== "CANG" ? [entry(ROUTE_PATHS.subAccountDailyReport, "账户日报", UsersRound)] : []),
      entry(ROUTE_PATHS.weekReport, "运营周报", CalendarRange),
    ]);
  }

  if (canView(ROUTE_PATHS.custodyMenu)) {
    addGroup(ROUTE_PATHS.custodyMenu, "电费监控", [
      entry(ROUTE_PATHS.statistics, "费用统计", ChartColumn),
      ...(poolType === "CANG" ? [entry(ROUTE_PATHS.venueBill, "电费参数", SlidersHorizontal)] : []),
    ]);
  }

  if (canView(ROUTE_PATHS.reviews)) {
    addDivider("before-reviews");
    items.push(entry(ROUTE_PATHS.reviews, "变更审核", ClipboardCheck));
  }

  addGroup("system-management", "系统管理", [
    ...(canOpenUserManagement ? [entry(ROUTE_PATHS.rbacCenter, "权限管理", ShieldUser)] : []),
    entry(ROUTE_PATHS.logs, "操作日志", FileText),
  ]);

  addDivider("before-utility");
  items.push(entry(ROUTE_PATHS.utility, "实用工具", Wrench));
  return { showOverview: canView(ROUTE_PATHS.landing), items };
}

interface SiderBarProps {
  visible: boolean;
  onProfileAction?: () => void;
}

export default function SiderBar({ visible, onProfileAction }: SiderBarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const scrollArea = useRef<HTMLDivElement>(null);
  const [hasMoreAbove, setHasMoreAbove] = useState(false);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  const [permissionIds, setPermissionIds] = useState<string>(localStorage.getItem("permission_ids") || "");
  const [permissionRoutes, setPermissionRoutes] = useState<string>(
    localStorage.getItem("permission_routes") || "",
  );
  const [authzPermissions, setAuthzPermissions] = useState<string>(
    localStorage.getItem("authz_permissions") || "",
  );

  const { collapsed } = useSettingsStore(useSelector(["collapsed"]));
  const showNDPoolType = useSettingsStore((state) => state.poolType);

  const { isDarkMode } = useTheme();

  const isAuthzCenter = location.pathname === ROUTE_PATHS.rbacCenter;
  const { allows } = useOrganizationPermissions();
  const canOpenCooling = showNDPoolType === "LN" && allows("venue-environment:read");
  const managementMode = userManagementMode(allows);
  const authzTab = adminSection(new URLSearchParams(location.search).get("tab"));

  const authzItems: MenuProps["items"] = [
    entry("back", "返回主导航", ArrowLeft),
    { type: "divider" },
    ...(managementMode !== "none"
      ? [
          entry("principals", adminSections.principals, UsersRound),
          entry("roles", adminSections.roles, UserRoundCog),
          entry("permissions", adminSections.permissions, ShieldCheck),
          entry("endpoints", adminSections.endpoints, Plug),
          entry("routes", adminSections.routes, Network),
          entry("overview", adminSections.overview, LayoutDashboard),
        ]
      : []),
  ];
  const { showOverview, items } = isAuthzCenter
    ? { showOverview: false, items: authzItems }
    : buildSidebarItems(
        permissionIds,
        permissionRoutes,
        authzPermissions,
        showNDPoolType,
        managementMode !== "none",
        canOpenCooling,
      );

  useEffect(() => {
    const update = (value?: string) => {
      setPermissionIds(value || localStorage.getItem("permission_ids") || "");
      setPermissionRoutes(localStorage.getItem("permission_routes") || "");
      setAuthzPermissions(localStorage.getItem("authz_permissions") || "");
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === "permission_ids" || e.key === "permission_routes" || e.key === "authz_permissions") {
        update(e.key === "permission_ids" ? (e.newValue ?? "") : undefined);
      }
    };
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<any>).detail;
      update(detail.permission_ids);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("permission_ids_updated", onCustom as EventListener);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("permission_ids_updated", onCustom as EventListener);
    };
  }, []);

  const selectedKey = isAuthzCenter ? authzTab : sidebarKey(location.pathname);

  useLayoutEffect(() => {
    const viewport = scrollArea.current;
    const menu = viewport?.querySelector('[role="menu"]');
    if (!visible || !viewport || !menu) return;

    const updateFade = () => {
      setHasMoreAbove(viewport.scrollTop > 1);
      setHasMoreBelow(viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop > 1);
    };
    const revealSelection = () => {
      const selected = menu.querySelector(".ant-menu-item-selected");
      if (selected && viewport.scrollHeight > viewport.clientHeight) {
        // 只滚动菜单，避免 scrollIntoView 在窗口缩放时连带滚动右侧正文。
        const bounds = viewport.getBoundingClientRect();
        const row = selected.getBoundingClientRect();
        const padding = parseFloat(getComputedStyle(viewport).scrollPaddingTop) || 0;
        const above = row.top - bounds.top - padding;
        const below = row.bottom - bounds.bottom + padding;
        if (above < 0) viewport.scrollTop += above;
        else if (below > 0) viewport.scrollTop += below;
      }
      updateFade();
    };

    // 折叠动画和权限变化会改变菜单高度。手动滚动时只更新渐隐，避免跳回选中项。
    const observer = new ResizeObserver(revealSelection);
    observer.observe(viewport);
    observer.observe(menu);
    viewport.addEventListener("scroll", updateFade, { passive: true });
    revealSelection();
    return () => {
      observer.disconnect();
      viewport.removeEventListener("scroll", updateFade);
    };
  }, [selectedKey, location.pathname, visible]);

  return (
    <Layout.Sider
      trigger={null}
      width={220}
      collapsible
      collapsed={collapsed}
      theme={isDarkMode ? "dark" : "light"}
      className={`${styles.sidebar} h-screen !sticky top-0 left-0 start-0`}
      style={{ display: visible ? undefined : "none" }}
    >
      <Link className={styles.brand} to="/" aria-label={`Mining Ops · ${t("矿业运营管理系统")}`}>
        <img src={logo} alt="" className="size-8 shrink-0 rounded-lg bg-blue-600" />
        {!collapsed && (
          <span className={styles.brandText}>
            <strong>Mining Ops</strong>
            <span>{t("矿业运营管理系统")}</span>
          </span>
        )}
      </Link>
      {showOverview && (
        <div className={styles.overviewSection}>
          <Tooltip title={collapsed ? t("运营总览") : null} placement="right">
            <Link
              to={ROUTE_PATHS.landing}
              className={styles.overview}
              aria-label={t("运营总览")}
              aria-current={selectedKey === ROUTE_PATHS.landing ? "page" : undefined}
              data-collapsed={collapsed}
            >
              <Gauge size={17} strokeWidth={1.75} aria-hidden="true" />
              {!collapsed && t("运营总览")}
            </Link>
          </Tooltip>
        </div>
      )}
      <div
        className={styles.scrollArea}
        ref={scrollArea}
        data-more-above={hasMoreAbove}
        data-more-below={hasMoreBelow}
      >
        <Menu
          theme={isDarkMode ? "dark" : "light"}
          mode="inline"
          items={items}
          selectedKeys={[selectedKey]}
          inlineIndent={15.5}
          className={`!border-e-0 ${styles.navigation}`}
          onClick={({ key }) => {
            if (isAuthzCenter) {
              if (key === "back") navigate(location.state?.authzReturnTo || ROUTE_PATHS.landing);
              else navigate(`${ROUTE_PATHS.rbacCenter}?tab=${key}`, { state: location.state, replace: true });
              return;
            }
            if (typeof key === "string" && key.startsWith("/") && key !== location.pathname) {
              navigate(
                key,
                key === ROUTE_PATHS.waterCooling
                  ? { state: { coolingReturnTo: location.pathname + location.search + location.hash } }
                  : key === ROUTE_PATHS.rbacCenter
                    ? { state: { authzReturnTo: location.pathname + location.search } }
                    : undefined,
              );
            }
          }}
        />
      </div>
      <UserAvatar collapsed={collapsed} onNavigate={onProfileAction} />
    </Layout.Sider>
  );
}
