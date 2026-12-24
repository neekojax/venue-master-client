import { type RouteObject } from "react-router-dom";
import { ProgressBar } from "@/components/progress-bar";
import { ROUTE_PATHS } from "@/constants/common";

import { t } from "@/locales";

export const userRoute: RouteObject = {
  path: ROUTE_PATHS.user,
  lazy: async () => ({
    Component: (await import("@/pages/user")).default,
  }),
  HydrateFallback: ProgressBar,
  handle: {
    title: t("修改密码"),
    crumb: () => t("修改密码"),
  },
};
