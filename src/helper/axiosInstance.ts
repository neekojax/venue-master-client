// axiosInstance.ts
import axios, { type InternalAxiosRequestConfig } from "axios";
import Cookies from "js-cookie";
import eventBus from "@/components/event-bus";
import { actionHeaders } from "./auditAction";
import { currentLogin, endLogin, renewLogin, stillSignedIn } from "./login-session";
import { ROUTE_PATHS } from "@/constants/common";
import { useSettingsStore } from "@/stores/modules/settings";

import { t } from "@/locales";

type LoginRequest = InternalAxiosRequestConfig & { loginInstance?: string; retried?: boolean };

const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_APP_API_URL,
});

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
    const request = config as LoginRequest;
    const login = currentLogin();
    if (request.loginInstance !== undefined && request.loginInstance !== login) {
      throw new Error(t("刷新 token 失败，用户请重新登录。"));
    }
    request.loginInstance = login;
    const token = Cookies.get("access_token");
    if (token) config.headers.set("Authorization", "Bearer " + token);
    else if (!Cookies.get("refresh_token") && !config.url?.includes("passport/captcha")) {
      eventBus.emit("redirect", ROUTE_PATHS.login);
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
    const request = response.config as LoginRequest;
    const login = request.loginInstance ?? "";
    if (login !== currentLogin()) throw new Error(t("刷新 token 失败，用户请重新登录。"));
    const blob = response.data instanceof Blob;
    // 文件下载也可能收到 JSON 格式的鉴权错误。
    let body = response.data;
    if (blob && response.data.type.includes("json")) {
      try {
        body = JSON.parse(await response.data.text());
      } catch {
        return response;
      }
    }
    const code = Number(body?.code);
    const sent = String(request.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    if (code === 200204 || (code === 200101 && !sent && Cookies.get("refresh_token"))) {
      if (!request.retried && stillSignedIn(login)) {
        request.retried = true;
        await renewLogin(login, sent);
        if (stillSignedIn(login)) return axiosInstance(request);
      }
      if (stillSignedIn(login)) endLogin(login);
      throw new Error(t("刷新 token 失败，用户请重新登录。"));
    }
    if (code === 200101 || code === 200205) {
      if (stillSignedIn(login)) endLogin(login);
      throw new Error(t("刷新 token 失败，用户请重新登录。"));
    }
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
    if (response.config.responseType === "blob" || blob) return response;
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
