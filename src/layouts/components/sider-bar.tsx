import { useEffect, useState } from "react";
import { FaRegChartBar } from "react-icons/fa";
import { MdMonitorHeart } from "react-icons/md";
import { SiNginxproxymanager } from "react-icons/si";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ApiOutlined,
  ArrowLeftOutlined,
  BranchesOutlined,
  HomeOutlined,
  ProductOutlined,
  ProfileOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  UserSwitchOutlined,
} from "@ant-design/icons"; //<RadiusSettingOutlined />
import { Layout, Menu, type MenuProps, Tooltip } from "antd";
import { FileText, ShieldCheck, ShieldUser, Waves, Wrench } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import logo from "../../../public/logo_middle.png";
import UserAvatar from "./user-avatar";
import { ROUTE_PATHS } from "@/constants/common";
import { useOrganizationPermissions } from "@/hooks/use-organization-permissions";
import { useSelector, useSettingsStore } from "@/stores";

import { t } from "@/locales";
import { adminSection, adminSections, userManagementMode } from "@/pages/rbac-center/admin-navigation";

// 递归函数，找到匹配的菜单项
const findSelectedKeys = (items: MenuProps["items"], pathname: string, path: string[] = []) => {
  const selectedKeys: string[] = [];
  let openKeys: string[] = [];

  const travel = (items: MenuProps["items"], pathname: string, path: string[]) => {
    for (const item of items ?? []) {
      if (!item) continue;
      if (item.key === pathname) {
        selectedKeys.push(pathname);
        openKeys = path;
        return;
      }
      if ("children" in item && item.children) {
        travel(item.children, pathname, item.type === "group" ? path : [...path, String(item.key)]);
      }
    }
  };

  travel(items, pathname, path);
  return { selectedKeys, openKeys };
};

const SiderItems = (
  permissionIds: string,
  permissionRoutes: string,
  authzPermissions: string,
  showNDPoolType: string,
  canOpenUserManagement: boolean,
  canOpenCooling: boolean,
) => {
  const roleIds = permissionIds
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const permissionKeys = authzPermissions
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const isSuperAdmin = permissionKeys.includes("system:all") || roleIds.includes("system-super-admin");

  const hasPermission = (route: string) => {
    if (route === ROUTE_PATHS.rbacCenter) {
      return !canOpenUserManagement || (!isSuperAdmin && !permissionRoutes.split(",").includes(route));
    }
    if (isSuperAdmin) {
      return false;
    }
    const routerArr = permissionRoutes.split(",");
    // console.log(routerArr);
    // console.log(route);
    // console.log(routerArr.includes(route));
    // console.log(permissionRoutes);
    return !routerArr.includes(route);
  };

  const systemItems = [
    {
      key: ROUTE_PATHS.rbacCenter,
      icon: <ShieldUser className="sidebar-tool-icon" size={18} />,
      label: t("权限管理", { context: "nav" }),
      hidden: hasPermission(ROUTE_PATHS.rbacCenter),
    },
    {
      key: ROUTE_PATHS.logs,
      icon: <FileText className="sidebar-tool-icon" size={18} />,
      label: t("操作日志", { context: "nav" }),
      hidden: hasPermission(ROUTE_PATHS.logs),
    },
  ].filter((item) => !item.hidden);

  return [
    {
      icon: <HomeOutlined />,
      label: t("首页"),
      key: ROUTE_PATHS.landing,
      hidden: hasPermission(ROUTE_PATHS.landing),
    },
    {
      icon: <MdMonitorHeart />,
      label: t("算力监控", { context: "nav" }),
      key: ROUTE_PATHS.mining,
      hidden: hasPermission(ROUTE_PATHS.mining),
      children: [
        {
          key: ROUTE_PATHS.miningHashRate,
          hidden: hasPermission(ROUTE_PATHS.miningHashRate),
          label: t("实时算力", { context: "nav" }),
        },
        {
          key: ROUTE_PATHS.farmMonitor,
          hidden: hasPermission(ROUTE_PATHS.farmMonitor),
          label: t("矿机监控", { context: "nav" }),
        },
        {
          key: ROUTE_PATHS.hashrateMonitor,
          hidden: hasPermission(ROUTE_PATHS.hashrateMonitor),
          label: t("算力核对"),
        },
        {
          key: ROUTE_PATHS.faultMonitor,
          hidden: hasPermission(ROUTE_PATHS.faultMonitor),
          label: t("故障机监控", { context: "nav", defaultValue: "故障监控" }),
        },
        {
          key: ROUTE_PATHS.abnormalAnalysis,
          hidden: hasPermission(ROUTE_PATHS.abnormalAnalysis),
          label: t("异常数分析", { context: "nav", defaultValue: "异常分析" }),
        },
        {
          key: ROUTE_PATHS.miningSetting,
          hidden: hasPermission(ROUTE_PATHS.miningSetting),
          label: t("账户列表", { context: "nav" }),
        },
        {
          key: ROUTE_PATHS.miningAgentSetting,
          hidden: hasPermission(ROUTE_PATHS.miningAgentSetting),
          label: t("矿机代理设置", { context: "nav", defaultValue: "代理设置" }),
        },
        {
          key: ROUTE_PATHS.assetHashrateHistory,
          hidden: hasPermission(ROUTE_PATHS.assetHashrateHistory),
          label: t("资产变更历史", { context: "nav", defaultValue: "资产历史" }),
        },
      ],
    },
    {
      key: ROUTE_PATHS.waterCooling,
      icon: <Waves className="sidebar-tool-icon" size={18} />,
      label: t("水冷监控", { context: "nav" }),
      hidden: !canOpenCooling || hasPermission(ROUTE_PATHS.waterCooling),
    },
    {
      icon: <SiNginxproxymanager />,
      label: t("场地管理", { context: "nav" }),
      key: ROUTE_PATHS.venue,
      hidden: hasPermission(ROUTE_PATHS.venue),
      children: [
        // {
        //   key: ROUTE_PATHS.miningSiteData,
        //   label: <Link to={ROUTE_PATHS.miningSiteData}>运行指标</Link>,
        // },
        ...(showNDPoolType == "CANG" || showNDPoolType == "LN"
          ? [
              {
                key: ROUTE_PATHS.venueEnvironment,
                hidden: hasPermission(ROUTE_PATHS.venueEnvironment),
                label: t("场地环境", { context: "nav" }),
              },
              {
                key: ROUTE_PATHS.venueWeather,
                hidden: hasPermission(ROUTE_PATHS.venueWeather),
                label: t("场地天气", { context: "nav" }),
              },
            ]
          : []),

        // {
        //   key: ROUTE_PATHS.eventLog,
        //   label: <Link to={ROUTE_PATHS.eventLog}>事件日志</Link>,
        // },
        {
          key: ROUTE_PATHS.eventAnalysis,
          hidden: hasPermission(ROUTE_PATHS.eventAnalysis),
          label: t("事件日志"),
        },
        {
          key: ROUTE_PATHS.venueSetting,
          hidden: hasPermission(ROUTE_PATHS.venueSetting),
          label: t("场地列表", { context: "nav" }),
        },
      ],
    },
    {
      icon: <FaRegChartBar />,
      label: t("报表", { context: "nav" }),
      key: ROUTE_PATHS.report,
      hidden: hasPermission(ROUTE_PATHS.report),
      children: [
        ...(showNDPoolType == "CANG"
          ? [
              {
                key: ROUTE_PATHS.dataSummary,
                hidden: hasPermission(ROUTE_PATHS.dataSummary),
                label: t("数据概览", { context: "nav" }),
              },
            ]
          : []),
        {
          key: ROUTE_PATHS.dailyReport,
          hidden: hasPermission(ROUTE_PATHS.dailyReport),
          label: t("运营日报", { context: "nav" }),
        },
        ...(showNDPoolType !== "CANG"
          ? [
              {
                key: ROUTE_PATHS.subAccountDailyReport,
                hidden: hasPermission(ROUTE_PATHS.subAccountDailyReport),
                label: t("账户日报", { context: "nav" }),
              },
            ]
          : []),
        {
          key: ROUTE_PATHS.weekReport,
          hidden: hasPermission(ROUTE_PATHS.weekReport),
          label: t("运营周报", { context: "nav" }),
        },
      ].filter(Boolean),
    },
    {
      icon: <ShieldCheck size={18} className="stroke-slate-100 [.ant-menu-item-selected_&]:stroke-white" />,
      key: ROUTE_PATHS.reviews,
      hidden: hasPermission(ROUTE_PATHS.reviews),
      label: t("变更审核"),
    },
    {
      icon: <ProductOutlined />,
      label: t("电费监控", { context: "nav" }),
      key: ROUTE_PATHS.custodyMenu,
      hidden: hasPermission(ROUTE_PATHS.custodyMenu),
      // hidden: localStorage.getItem("permission_ids") !== "role-venue-ops",
      children: [
        // {
        //   key: ROUTE_PATHS.setting,
        //   label: <Link to={ROUTE_PATHS.setting}>基础设置</Link>,
        // },
        {
          key: ROUTE_PATHS.statistics,
          hidden: hasPermission(ROUTE_PATHS.statistics),
          label: t("费用统计", { context: "nav" }),
        },
        ...(showNDPoolType == "CANG"
          ? [
              {
                key: ROUTE_PATHS.venueBill,
                hidden: hasPermission(ROUTE_PATHS.venueBill),
                label: t("电费参数", { context: "nav" }),
              },
            ]
          : []),
        // {
        //   key: ROUTE_PATHS.dailyAveragePrice,
        //   label: <Link to={ROUTE_PATHS.dailyAveragePrice}>BTC均价</Link>,
        // },
      ],
    },
    {
      type: "group" as const,
      key: "system-management",
      className: "[&>.ant-menu-item-group-title]:!p-0",
      label: (
        <span className="block px-7 pt-4 pb-1 text-[13px] font-medium leading-5 text-slate-400 [.ant-menu-inline-collapsed_&]:hidden">
          {t("系统管理", { context: "nav" })}
        </span>
      ),
      hidden: systemItems.length === 0,
      children: systemItems,
    },
    {
      type: "divider" as const,
      key: "before-utility",
      className: "!mx-4 !mt-5 !mb-2 !border-white/15 first:hidden",
    },
    {
      key: ROUTE_PATHS.utility,
      icon: <Wrench className="sidebar-tool-icon" size={18} />,
      label: t("实用工具", { context: "nav" }),
    },

    // {
    //   icon: <MenuOutlined />,
    //   label: "收益管理",
    //   key: ROUTE_PATHS.nestMenu,
    //   children: [
    //     {
    //       key: ROUTE_PATHS.link,
    //       label: <Link to={ROUTE_PATHS.link}>观察者链接</Link>,
    //     },
    //     {
    //       key: ROUTE_PATHS.report,
    //       label: <Link to={ROUTE_PATHS.report}>收益记录</Link>,
    //     },
    //   ],
    // },
    // {
    //   icon: <RadiusSettingOutlined />,
    //   label: <Link to={ROUTE_PATHS.base}>模版管理</Link>,
    //   key: ROUTE_PATHS.base,
    // },
  ].filter((item) => !item.hidden);
};

interface SiderBarProps {
  visible: boolean;
  onProfileAction?: () => void;
}

export default function SiderBar({ visible, onProfileAction }: SiderBarProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const [openKeys, setOpenKeys] = useState<string[]>();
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
    { key: "back", icon: <ArrowLeftOutlined />, label: t("返回主导航") },
    { type: "divider" },
    ...(managementMode !== "none"
      ? [
          { key: "principals", icon: <UserSwitchOutlined />, label: t(adminSections.principals) },
          { key: "roles", icon: <TeamOutlined />, label: t(adminSections.roles) },
          { key: "permissions", icon: <SafetyCertificateOutlined />, label: t(adminSections.permissions) },
          { key: "endpoints", icon: <ApiOutlined />, label: t(adminSections.endpoints) },
          { key: "routes", icon: <BranchesOutlined />, label: t(adminSections.routes) },
          { key: "overview", icon: <ProfileOutlined />, label: t(adminSections.overview) },
        ]
      : []),
  ];
  const itemList: MenuProps["items"] = isAuthzCenter
    ? authzItems
    : SiderItems(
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

  const menuPath = location.pathname.startsWith(`${ROUTE_PATHS.logs}/`)
    ? ROUTE_PATHS.logs
    : location.pathname;
  const { selectedKeys, openKeys: selectedParents } = findSelectedKeys(itemList, menuPath);

  return (
    <Layout.Sider
      trigger={null}
      collapsible
      collapsed={collapsed}
      theme={isDarkMode ? "dark" : "light"}
      className="h-screen !sticky top-0 left-0 start-0 [&>.ant-layout-sider-children]:flex [&>.ant-layout-sider-children]:flex-col"
      style={{ display: visible ? undefined : "none" }}
    >
      <Link
        className="font-bold text-xl hover:text-current h-20 shrink-0 flex justify-center items-center gap-2 text-nowrap"
        to="/"
      >
        <div className="h-20 flex items-center px-4 bg-slate-900/40 border-b border-white/10">
          <div className="size-10 rounded-lg bg-gradient-to-br from-brand-500 to-blue-600 flex items-center justify-center mr-0 ring-1 ring-white/10 relative overflow-hidden shrink-0">
            <img src={logo} alt="Logo" className="size-10 rounded" />
          </div>
          {collapsed ? null : (
            <div className="leading-none mt-0 ml-2 min-w-0" style={{ marginTop: "12px" }}>
              <Tooltip title={t("运营管理系统")} placement="right">
                <h1 className="text-white font-semibold text-sm leading-none max-w-[176px] truncate cursor-default">
                  {t("运营管理系统")}
                </h1>
              </Tooltip>
              <p className="text-[10px] text-slate-400 leading-none max-w-[176px] truncate">
                Operation System
              </p>
            </div>
          )}
        </div>
      </Link>
      <Menu
        theme={isDarkMode ? "dark" : "light"}
        mode="inline"
        items={itemList}
        selectedKeys={isAuthzCenter ? [authzTab] : selectedKeys}
        openKeys={openKeys ?? selectedParents}
        onOpenChange={setOpenKeys}
        className="!border-e-0 flex-1 min-h-0 overflow-y-auto"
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
      <UserAvatar collapsed={collapsed} onNavigate={onProfileAction} />
    </Layout.Sider>
  );
}
