import { type LoginData, LoginError } from "./login-result";

import { clearTokens, loginInstanceKey, withSessionLock, writeTokens } from "@/helper/login-session";

export function saveLogin(name: string, data: LoginData) {
  return withSessionLock(async () => {
    const fields = {
      [loginInstanceKey]: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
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
      writeTokens(data.access_token, data.refresh_token);
      return;
    } catch {
      // 存储失败时回滚已写入的登录信息。
    }

    try {
      if (savingCookies) {
        clearTokens();
      }
      for (const [key, value] of previous) {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      }
    } catch {
      // 浏览器可能连清理操作也拒绝，仍需展示原来的登录错误。
    }
    throw new LoginError();
  });
}
