import { Fragment, isValidElement, type ReactNode } from "react";
import { Link, type LinkProps, useLocation, useMatches } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { ROUTE_PATHS } from "@/constants/common";

import styles from "./header.module.css";

import { t } from "@/locales";
import { adminSection, adminSections } from "@/pages/rbac-center/admin-navigation";

export default function Breadcrumb() {
  const matches = useMatches();
  const { pathname, search } = useLocation();
  const items = matches.flatMap(({ id, handle }) => {
    const crumb = (handle as { crumb?: () => ReactNode } | undefined)?.crumb;
    return crumb ? [{ id, title: crumb() }] : [];
  });

  if (pathname === ROUTE_PATHS.rbacCenter) {
    const section = adminSection(new URLSearchParams(search).get("tab"));
    items.push({ id: section, title: t(adminSections[section]) });
  }

  const current = items.pop()?.title;
  // 路由中部分面包屑自带链接，当前位置只展示名称，保留上级入口。
  const label =
    isValidElement<LinkProps>(current) && current.type === Link
      ? current.props.children
      : (current ?? t("运营总览"));
  return (
    <nav className={styles.breadcrumb} aria-label={t("当前位置")}>
      {current != null && (
        <div className={styles.parents}>
          <Link to={ROUTE_PATHS.landing}>{t("运营总览")}</Link>
          {items.map(({ id, title }) => (
            <Fragment key={id}>
              <ChevronRight size={12} aria-hidden="true" />
              <span>{title}</span>
            </Fragment>
          ))}
        </div>
      )}
      <span
        className={styles.currentPage}
        aria-current="page"
        title={typeof label === "string" ? label : undefined}
      >
        {label}
      </span>
    </nav>
  );
}
