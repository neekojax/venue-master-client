import Cookies from "js-cookie";
import { type LoginData, LoginError } from "./login-result";
import { getCookieDomain } from "@/constants/common";

export function saveLogin(name: string, data: LoginData) {
  const options = { domain: getCookieDomain(), path: "/" };
  const fields = {
    user: name,
    user_id: data.id,
    user_access_level: data.user_access_level,
    user_access_type: data.user_access_type.join(","),
    venue_id: (data.venue_id ?? []).join(","),
  };
  const previous = new Map<string, string | null>();
  let savingCookies = false;
  try {
    sessionStorage.removeItem("email-verification-deferred");
    for (const [key, value] of Object.entries(fields)) {
      previous.set(key, localStorage.getItem(key));
      localStorage.setItem(key, value);
    }

    savingCookies = true;
    Cookies.set("access_token", data.access_token, options);
    Cookies.set("refresh_token", data.refresh_token, options);
    // 浏览器可能静默拒绝 Cookie（域名不匹配或站点存储受限）。
    if (
      Cookies.get("access_token") === data.access_token &&
      Cookies.get("refresh_token") === data.refresh_token
    )
      return;
  } catch {
    // 存储失败时回滚已写入的登录信息。
  }

  try {
    if (savingCookies) {
      Cookies.remove("access_token", options);
      Cookies.remove("refresh_token", options);
    }
    for (const [key, value] of previous) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
  } catch {
    // 浏览器可能连清理操作也拒绝，仍需展示原来的登录错误。
  }
  throw new LoginError();
}
