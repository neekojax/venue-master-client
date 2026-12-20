import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSelector, useSettingsStore } from "@/stores";

import { checkPermission } from "@/service/api/auth";

const noPermissions: string[] = [];

export function organizationPermissionQuery(poolType: string, actor = localStorage.getItem("user_id")) {
  return { queryKey: ["organization-permissions", actor, poolType], queryFn: checkPermission };
}

export function useOrganizationPermissions() {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const { data, isPending, error, refetch } = useQuery(organizationPermissionQuery(poolType));
  const keys: string[] = data?.data?.domains?.[poolType] ?? noPermissions;
  const allows = useCallback((key: string) => keys.includes("system:all") || keys.includes(key), [keys]);
  return {
    organization: poolType,
    isPending,
    error,
    refetch,
    allows,
    platformReviewer:
      !!data?.data?.platform_reviewer &&
      (data?.data?.permissions ?? []).some((p: string) =>
        ["access-review:decide", "authz:manage", "system:all"].includes(p),
      ),
  };
}
