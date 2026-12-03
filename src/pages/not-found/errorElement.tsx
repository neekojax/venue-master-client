import { useLayoutEffect, useState } from "react";
import { useRouteError } from "react-router-dom";
import { Button, Result } from "antd";
import { ProgressBar } from "@/components/progress-bar";
import { reloadRouteCssOnce } from "@/router/route-css-retry";

import { t } from "@/locales";

export default function RouteErrorPage() {
  const error = useRouteError();
  const [reloading, setReloading] = useState(false);

  useLayoutEffect(() => {
    // eslint-disable-next-line no-console
    console.error("Route failed to load:", error);
    if (
      error instanceof Error &&
      error.message.startsWith("Unable to preload CSS for ") &&
      reloadRouteCssOnce()
    ) {
      setReloading(true);
    }
  }, [error]);

  if (reloading) return <ProgressBar />;

  return (
    <Result
      status="error"
      title={t("页面加载失败")}
      extra={
        <Button type="primary" onClick={() => window.location.reload()}>
          {t("刷新")}
        </Button>
      }
    />
  );
}
