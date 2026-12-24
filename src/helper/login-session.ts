import axios from "axios";
import Cookies from "js-cookie";
import eventBus from "@/components/event-bus";
import { actionHeaders } from "./auditAction";
import { getCookieDomain, ROUTE_PATHS } from "@/constants/common";
import { clearLoginSessionStorage } from "@/utils/account-preferences";

import { t } from "@/locales";

// 只用来识别浏览器内的登录切换，不在本地存储中保存令牌。
export const loginInstanceKey = "ops_login_instance";
export const currentLogin = () =>
  localStorage.getItem(loginInstanceKey) || localStorage.getItem("user_id") || "";

const cookieOptions = () => ({
  path: "/",
  domain: getCookieDomain(),
  sameSite: "lax" as const,
  secure: location.protocol === "https:",
});

export function writeTokens(access: string, refresh: string) {
  const options = cookieOptions();
  Cookies.set("refresh_token", refresh, options);
  Cookies.set("access_token", access, options);
  if (Cookies.get("access_token") !== access || Cookies.get("refresh_token") !== refresh) {
    throw new Error(t("刷新 token 失败"));
  }
}

export function clearTokens() {
  Cookies.remove("access_token", cookieOptions());
  Cookies.remove("refresh_token", cookieOptions());
}

export function endLogin(login: string) {
  if (currentLogin() !== login) return;
  clearTokens();
  clearLoginSessionStorage();
  eventBus.emit("redirect", ROUTE_PATHS.login);
}

// 同源标签页共同串行处理凭证替换。没有 Web Locks 时仍在页面内串行，服务端执行版本校验。
let tail: Promise<void> = Promise.resolve();
export async function withSessionLock<T>(run: () => Promise<T>): Promise<T> {
  if (navigator.locks) return navigator.locks.request("ops:login-session", run);
  const next = tail.then(run, run);
  tail = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

const loginError = () => new Error(t("刷新 token 失败，用户请重新登录。"));
const transport = () => ({
  baseURL: import.meta.env.VITE_APP_API_URL,
  timeout: 15000,
  headers: actionHeaders(),
});

let refreshing: { login: string; promise: Promise<void> } | undefined;
let exiting: { login: string; promise: Promise<void> } | undefined;

export function stillSignedIn(login: string) {
  return !!login && login === currentLogin() && exiting?.login !== login;
}

async function rotate(login: string, sentAccess: string) {
  if (!stillSignedIn(login)) throw loginError();
  const current = Cookies.get("access_token") ?? "";
  if (current && current !== sentAccess) return; // 其他请求或标签页已刷新
  const refresh = Cookies.get("refresh_token");
  if (!refresh) {
    endLogin(login);
    throw loginError();
  }
  // 使用独立请求，避免刷新接口进入业务重试拦截器。
  const { data: body } = await axios
    .put("passport/refresh-token", { refresh_token: refresh }, transport())
    .catch(() => {
      throw new Error(t("网络异常，请重试"));
    });
  if (login !== currentLogin()) throw loginError();
  if (Cookies.get("refresh_token") !== refresh) {
    if (Cookies.get("access_token") && Cookies.get("access_token") !== current) return;
    throw loginError();
  }
  if (body?.success !== true || Number(body.code) !== 0) {
    if ([200101, 200205].includes(Number(body?.code))) {
      endLogin(login);
      throw loginError();
    }
    throw new Error(t("刷新 token 失败"));
  }
  const access = body.data?.access_token;
  const rotated = body.data?.refresh_token;
  try {
    if (
      typeof access !== "string" ||
      !access ||
      typeof rotated !== "string" ||
      !rotated ||
      rotated === refresh
    ) {
      throw loginError();
    }
    writeTokens(access, rotated);
  } catch {
    endLogin(login);
    throw loginError();
  }
}

export function renewLogin(login: string, sentAccess: string): Promise<void> {
  if (refreshing?.login === login) return refreshing.promise;
  const promise = withSessionLock(() => rotate(login, sentAccess)).finally(() => {
    if (refreshing?.promise === promise) refreshing = undefined;
  });
  refreshing = { login, promise };
  return promise;
}

export function logoutCurrent(): Promise<void> {
  const login = currentLogin();
  if (exiting?.login === login) return exiting.promise;
  const promise = withSessionLock(async () => {
    if (currentLogin() !== login) return;
    for (let attempt = 0; attempt < 2; attempt++) {
      const refresh = Cookies.get("refresh_token");
      if (!refresh) break;
      const { data } = await axios
        .post("passport/logout", { refresh_token: refresh }, transport())
        .catch(() => {
          throw new Error(t("网络异常，请重试"));
        });
      if (currentLogin() !== login) return;
      if (data?.success === true && Number(data.code) === 0) break;
      if (Number(data?.code) === 200205) {
        // 不支持 Web Locks 的浏览器中，另一个标签页可能刚完成轮换。
        if (Cookies.get("refresh_token") === refresh) break;
        if (attempt === 0) continue;
      }
      throw new Error(t("操作失败，请稍后再试"));
    }
    endLogin(login);
  }).finally(() => {
    if (exiting?.promise === promise) exiting = undefined;
  });
  exiting = { login, promise };
  return promise;
}
