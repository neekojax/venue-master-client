import { Link, useLocation, useMatches } from "react-router-dom";
import { Breadcrumb as AntdBreadcrumb } from "antd";
import { ROUTE_PATHS } from "@/constants/common";

import { t } from "@/locales";
import { adminSection, adminSections } from "@/pages/rbac-center/admin-navigation";

export default function Breadcrumb() {
  const matches = useMatches();
  const { pathname, search } = useLocation();
  const items = matches
    .filter((match) => Boolean((match.handle as any)?.crumb))
    .map((match) => ({
      title: (match.handle as any)?.crumb?.(),
    }));

  if (pathname === ROUTE_PATHS.rbacCenter) {
    const section = adminSection(new URLSearchParams(search).get("tab"));
    items.push({ title: t(adminSections[section]) });
  }

  return (
    <AntdBreadcrumb items={[{ title: <Link to={ROUTE_PATHS.landing}>{t("运营总览")}</Link> }, ...items]} />
  );
}
