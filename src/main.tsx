import { startWithAudit } from "./helper/auditAction";
import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { ConfigProvider } from "antd";
import { ErrorBoundary } from "./components/error-boundary";
import { setupAppVersionNotification, setupDevWarningFilter } from "./plugins/app";
import App from "./App";

import "@fortawesome/fontawesome-free/css/all.min.css";
// import { setupGlobalErrorHandler } from "./utils/errorHandler";
import "antd/dist/reset.css"; // 这是必要的重置样式
import "./styles/index.css";
import "./styles/light.css";
import "./styles/dark.css";
import "./styles/table.css";
import "./styles/radio.css";
import "./styles/custom-select.css";
import "./styles/extend.css";

import "@/locales"; // 必须最先导入：初始化 i18n，保证模块顶层 t() 调用时语言已就绪

// setupGlobalErrorHandler();
// ✅ 在应用渲染前执行版本检查
setupAppVersionNotification();
// ✅ 开发环境下过滤无害的库级警告（例如 findDOMNode deprecated）
setupDevWarningFilter();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000, // 数据变得 "陈旧"（stale）的时间 10s
      refetchOnWindowFocus: false, // 窗口聚焦时重新获取数据
      refetchOnReconnect: false, // 网络重新连接时重新获取数据
      retry: false, // 失败时重试
    },
  },
});

startWithAudit(() => createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <ConfigProvider
          theme={{
            // algorithm: MappingAlgorithm.Light,
            token: {
              colorPrimary: "#1890ff", // 主色调：亮蓝
              colorInfo: "#1890ff", // 信息色
              colorSuccess: "#52c41a", // 成功绿
              colorWarning: "#faad14", // 警告橙
              colorError: "#ff4d4f", // 错误红
              colorText: "#1f1f1f", // 主文本色
              colorBgContainer: "#ffffff", // 主容器背景色
              colorBorder: "#d9d9d9", // 边框色
            },
          }}
        >
          <App />
        </ConfigProvider>
        <ReactQueryDevtools initialIsOpen={false} />
      </QueryClientProvider>
    </HelmetProvider>
  </ErrorBoundary>,
));
