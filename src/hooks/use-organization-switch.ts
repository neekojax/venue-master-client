import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ROUTE_PATHS } from "@/constants/common";
import { setPoolType, useSelector, useSettingsStore } from "@/stores";

function readOrganizations(): string[] {
  try {
    // 页面在路由鉴权完成后挂载，此时最新权限已写入 groups。
    const groups = JSON.parse(
      localStorage.getItem("groups") || localStorage.getItem("organizations") || "[]",
    );
    return Array.isArray(groups) ? groups : [];
  } catch {
    return [];
  }
}

export function useOrganizationSwitch() {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const navigate = useNavigate();
  const switchOrganization = (value: string) => {
    setPoolType(value);
    navigate(ROUTE_PATHS.landing);
  };

  const [orgs, setOrgs] = useState(readOrganizations);
  useEffect(() => {
    const handlePermissionUpdated = (event: Event) => {
      const groups = (event as CustomEvent).detail?.groups;
      if (Array.isArray(groups)) setOrgs(groups);
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === "organizations" || event.key === "groups") setOrgs(readOrganizations());
    };
    window.addEventListener("permission_ids_updated", handlePermissionUpdated);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("permission_ids_updated", handlePermissionUpdated);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const options = useMemo(
    () => orgs.map((org) => ({ value: org === "CANGO" ? "CANG" : org, label: org })),
    [orgs],
  );

  return { poolType, options, switchOrganization };
}
