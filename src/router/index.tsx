import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";
import { ProgressBar } from "@/components/progress-bar";
import { baseRoute } from "./modules/base";
import { dashboardRoute } from "./modules/dashboard";
import { landingRoute } from "./modules/landing";
import { userRoute } from "./modules/user";
import { clearRouteCssRetry } from "./route-css-retry";
import { ROUTE_PATHS } from "@/constants/common";
import { custodyMenuRoute } from "@/router/modules/custody-statistics.tsx";
import { hashDetailRoute } from "@/router/modules/hash-detail.tsx";
import { logsRoute } from "@/router/modules/logs.tsx";
import { miningRoute } from "@/router/modules/mining.tsx";
import { poolHashHistoryRoute } from "@/router/modules/pool-hash-history.tsx";
import { poolProfitHistoryRoute } from "@/router/modules/pool-profit-history.tsx";
import { profitDetailRoute } from "@/router/modules/profit-detail.tsx";
import { rbacCenterRoute } from "@/router/modules/rbac-center.tsx";
import { recentSubAccountStatusRoute } from "@/router/modules/recent-sub-account-status.tsx";
import { reportRoute } from "@/router/modules/report.tsx";
import { utilityRoute } from "@/router/modules/utility.tsx";
import { venueRoute, waterCoolingRoute } from "@/router/modules/venue.tsx";

import { auditNavigation, enterAuditPage } from "@/helper/auditAction";
import { t } from "@/locales";
import RouteErrorPage from "@/pages/not-found/errorElement";

const routes: RouteObject[] = [
  {
    path: ROUTE_PATHS.login,
    errorElement: <RouteErrorPage />,
    lazy: async () => ({
      Component: (await import("@/pages/login")).default,
    }),
    HydrateFallback: ProgressBar,
  },
  {
    path: "/",
    lazy: async () => ({
      Component: (await import("@/layouts")).default,
    }),
    HydrateFallback: ProgressBar,
    errorElement: <RouteErrorPage />,
    children: [
      {
        index: true,
        element: <Navigate replace to={ROUTE_PATHS.landing} />,
      },
      userRoute,
      miningRoute,
      waterCoolingRoute,
      landingRoute,
      dashboardRoute,
      venueRoute,
      reportRoute,
      baseRoute,
      hashDetailRoute,
      profitDetailRoute,
      recentSubAccountStatusRoute,
      poolProfitHistoryRoute,
      poolHashHistoryRoute,
      custodyMenuRoute,
      utilityRoute,
      {
        handle: { crumb: () => t("系统管理") },
        children: [rbacCenterRoute, logsRoute],
      },
      {
        path: ROUTE_PATHS.reviews + "/:id",
        lazy: async () => ({ Component: (await import("@/pages/reviews/request-page")).default }),
        handle: { title: t("申请详情"), crumb: () => t("申请详情") },
      },
      {
        path: ROUTE_PATHS.reviews,
        lazy: async () => ({ Component: (await import("@/pages/reviews")).default }),
        handle: { title: t("变更审核"), crumb: () => t("变更审核") },
      },
    ],
  },
  {
    path: "*",
    errorElement: <RouteErrorPage />,
    lazy: async () => ({
      Component: (await import("@/pages/not-found")).default,
    }),
    HydrateFallback: ProgressBar,
  },
];

export const router = createBrowserRouter(routes, {
  basename: import.meta.env.VITE_APP_BASE_URL,
  future: {
    v7_relativeSplatPath: true,
    v7_fetcherPersist: true,
    v7_normalizeFormMethod: true,
    v7_partialHydration: true,
    v7_skipActionErrorRevalidation: true,
  },
});

let previousLocation = router.state.location;
function observeLocation(state: typeof router.state) {
  const template = state.matches.reduce((parent, { route }) => {
    if (!route.path) return parent;
    return route.path.startsWith("/") ? route.path : parent.replace(/\/$/, "") + "/" + route.path;
  }, "/");
  const { location } = state;
  const queryChange =
    state.historyAction !== "POP" &&
    previousLocation.pathname === location.pathname &&
    previousLocation.search !== location.search;
  previousLocation = location;
  auditNavigation(location.key, template, location.search, queryChange);
}
observeLocation(router.state);
router.subscribe((state) => {
  observeLocation(state);
  const { initialized, navigation, errors } = state;
  if (initialized && navigation.state === "idle" && !errors) clearRouteCssRetry();
});

const subscribe = router.subscribe.bind(router);
router.subscribe = (listener) => {
  let renderedKey = router.state.location.key;
  return subscribe((state, meta) => {
    if (renderedKey === state.location.key) return listener(state, meta);
    renderedKey = state.location.key;
    return enterAuditPage(() => listener(state, meta));
  });
};
