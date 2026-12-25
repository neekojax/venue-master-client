import { ReloadOutlined, SwapOutlined } from "@ant-design/icons";
import { Button, Dropdown, Spin } from "antd";
import { CloudOff } from "lucide-react";
import Illustration, { type MonitorKind } from "./Illustration";
import type { monitorSiteState } from "./state";
import { useOrganizationSwitch } from "@/hooks/use-organization-switch";

import { t } from "@/locales";

interface MonitorSiteStateProps {
  kind: MonitorKind;
  state: Exclude<ReturnType<typeof monitorSiteState>, "ready">;
  refreshing: boolean;
  onRefresh: () => void;
}

export default function MonitorSiteState({ kind, state, refreshing, onRefresh }: MonitorSiteStateProps) {
  const { options, poolType, switchOrganization } = useOrganizationSwitch();
  const otherOrgs = options.filter((org) => org.value !== poolType);
  const canSwitch =
    state === "empty" &&
    localStorage.getItem("user_access_level") !== "special" &&
    options.length > 1 &&
    otherOrgs.length > 0;
  const failed = state === "error";

  return (
    <section
      className="grid min-h-[calc(100dvh-var(--app-header-height,64px)-var(--monitor-spacing,32px))] place-items-center rounded-xl border border-slate-200 bg-white px-5 pt-8 pb-[max(32px,16vh)] text-center dark:border-slate-700 dark:bg-slate-900"
      aria-busy={state === "loading" || refreshing}
    >
      {state === "loading" ? (
        <Spin delay={200} aria-label={t("加载中")} />
      ) : (
        <div className="flex flex-col items-center">
          <div role={failed ? "alert" : "status"} className="flex flex-col items-center">
            {failed ? (
              <CloudOff size={64} strokeWidth={1.25} className="my-5 text-slate-400" aria-hidden />
            ) : (
              <Illustration kind={kind} />
            )}
            <h2 className="mt-4 mb-2 text-lg font-semibold leading-7 text-slate-800 dark:text-slate-100">
              {failed ? t("监控数据加载失败") : t("暂无可监控的场地")}
            </h2>
            <p className="m-0 max-w-md text-balance text-sm leading-6 text-slate-500 dark:text-slate-300">
              {failed
                ? t("请稍后重试，或联系管理员。")
                : canSwitch
                  ? t("可切换组织，或联系管理员确认场地授权。")
                  : t("请联系管理员确认当前组织的场地授权。")}
            </p>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {canSwitch && (
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: otherOrgs.map(({ value, label }) => ({ key: value, label })),
                  onClick: ({ key }) => switchOrganization(key),
                }}
              >
                <Button
                  type="primary"
                  size="middle"
                  icon={<SwapOutlined aria-hidden />}
                  className="!h-9 !rounded-lg"
                >
                  {t("切换组织")}
                </Button>
              </Dropdown>
            )}
            <Button
              type={canSwitch ? "default" : "primary"}
              size="middle"
              className="!h-9 !rounded-lg"
              icon={<ReloadOutlined aria-hidden />}
              onClick={onRefresh}
              loading={refreshing}
            >
              {failed ? t("重试") : t("刷新")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
