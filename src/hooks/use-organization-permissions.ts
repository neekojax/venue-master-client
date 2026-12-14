import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSelector, useSettingsStore } from "@/stores";

import { checkPermission } from "@/service/api/auth";

export function useOrganizationPermissions() {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ["organization-permissions", localStorage.getItem("user_id"), poolType],
    queryFn: checkPermission,
  });
  const keys: string[] = data?.data?.domains?.[poolType] ?? [];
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
