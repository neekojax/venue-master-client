// axiosInstance.ts
import axios from "axios";
import Cookies from "js-cookie";
import eventBus from "@/components/event-bus";
import { actionHeaders } from "./auditAction";
import { getCookieDomain, ROUTE_PATHS } from "@/constants/common.ts";
import { useSettingsStore } from "@/stores/modules/settings";

import { t } from "@/locales";

// 存储当前的请求队列
let isRefreshing = false;
let subscribers: Array<(token: string) => void> = [];
// 添加请求订阅
const subscribeTokenRefresh = (callback: (token: string) => void) => {
  subscribers.push(callback);
};

// 通知所有订阅者
const onRefreshed = (newToken: string) => {
  subscribers.forEach((callback) => callback(newToken));
  subscribers = []; // 清空订阅者
};

const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_APP_API_URL,
});

// 刷新 token 的函数
const refreshToken = async () => {
  try {
    const token = Cookies.get("refresh_token");
    const response = await axiosInstance.put("passport/refresh-token", { refresh_token: token }); // 替换为您的 API 路径
    return response.data; // 返回新的 token 数据
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (error) {
    throw new Error(t("刷新 token 失败"));
  }
};

// 请求拦截器（如果需要，可以在这里添加请求头等）
axiosInstance.interceptors.request.use(
  (config) => {
    if (!config.headers.has("X-Action-ID")) {
      for (const [key, value] of Object.entries(actionHeaders())) {
        config.headers.set(key, value);
      }
    }
    if (
      config.method &&
      ["post", "put", "patch", "delete"].includes(config.method) &&
      /^\/authz\/(role-templates|frontend-routes|permissions|endpoints)(?:\/|$)/.test(config.url ?? "")
    ) {
      // Keep the original organization if the request is replayed after token renewal.
      config.params = { audit_organization: useSettingsStore.getState().poolType, ...config.params };
    }
    // 在请求中添加自定义逻辑，比如添加 token
    const token = Cookies.get("access_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      eventBus.emit("redirect", ROUTE_PATHS.login); // Emit the redirect event
    }
    return config;
  },
  (error) => {
    throw error;
  },
  { synchronous: true },
);

// 响应拦截器
axiosInstance.interceptors.response.use(
  async (response) => {
    // 服务端在执行业务前要求超管说明用途，补齐原因后只重发一次。
    if (
      response.headers["x-privileged-reason-required"] === "1" &&
      !response.config.headers["X-Privileged-Reason"]
    ) {
      const reason = window.prompt("本次操作使用超级管理员权限，请填写使用原因。")?.trim();
      if (!reason || reason.length > 500) throw new Error("请填写 1 至 500 字的超管使用原因");
      response.config.headers["X-Privileged-Reason"] = encodeURIComponent(reason);
      return axiosInstance(response.config);
    }
    // 如果响应是 blob，直接返回完整 response，保留 headers 等信息用于下载
    if (response.config.responseType === "blob") {
      return response;
    }

    // 如果返回的内容真的是 Blob，也可以进行容错拦截
    if (response.data instanceof Blob) {
      return response;
    }

    // @ts-ignore
    if (response && response.data?.code == 200204) {
      // 验证码过期，需要刷新验证码
      if (!isRefreshing) {
        isRefreshing = true;
        try {
          const newTokenData = await refreshToken();
          Cookies.set("access_token", newTokenData.access_token, { domain: getCookieDomain(), path: "/" }); // 更新存储的 token

          onRefreshed(newTokenData.access_token); // 通知所有订阅者
          isRefreshing = false; // 重新设置为 false
          // 重新发送原始请求
          response.config.headers.Authorization = `Bearer ${newTokenData.token}`;
          return axiosInstance(response.config);
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
        } catch (error) {
          isRefreshing = false;
          eventBus.emit("redirect", ROUTE_PATHS.login); // Emit the redirect event
          return Promise.reject(new Error(t("刷新 token 失败，用户请重新登录。")));
        }
      }

      // 如果正在刷新 token，订阅当前请求
      return new Promise((resolve) => {
        subscribeTokenRefresh((newToken: any) => {
          response.config.headers.Authorization = `Bearer ${newToken}`;
          resolve(axiosInstance(response.config));
        });
      });
    }

    // 处理 token 刷新
    if (response && response.data?.code === 200205) {
      Cookies.remove("access_token", { domain: getCookieDomain(), path: "/" });
      eventBus.emit("redirect", ROUTE_PATHS.login); // Emit the redirect event
      return Promise.reject(new Error("User needs to log in")); // 直接返回，后续逻辑不再执行
    }

    return response.data; // 直接返回数据部分
  },
  (error) => {
    const { response } = error;

    // 处理错误消息
    const errorMessage = getErrorMessage(response);
    // Preserve only the transport classification. Never propagate request headers or credentials.
    return Promise.reject(
      Object.assign(new Error(errorMessage), { status: response?.status, code: error.code }),
    );
  },
);

// 提取错误信息
const getErrorMessage = (response: any) => {
  let errorMessage = t("网络响应不正常");
  try {
    const errorData = response.data;
    if (errorData && (errorData.error || errorData.message)) {
      errorMessage = errorData.error || errorData.message; // 展示接口返回的具体错误信息
    }
  } catch {
    // 如果解析失败，保留默认错误信息
  }
  return errorMessage;
};

export default axiosInstance;
