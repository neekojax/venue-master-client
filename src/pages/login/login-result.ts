const messages = {
  credentials: "账号或密码错误",
  network: "网络异常，请重试",
  failed: "登录失败，请重试",
  limited: "登录过于频繁，请稍后重试",
  retryAfter: "登录过于频繁，{{seconds}} 秒后重试",
};

export class LoginError extends Error {
  readonly seconds?: number;

  constructor(kind: keyof typeof messages = "failed", seconds?: number) {
    super(messages[kind]);
    this.seconds = seconds;
  }
}

export interface LoginData {
  id: string;
  access_token: string;
  refresh_token: string;
  user_access_level: string;
  user_access_type: string[];
  venue_id: number[] | null;
}

interface LoginResponse {
  status: number;
  data: unknown;
  headers?: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function parseLoginResponse({ status, data: body, headers = {} }: LoginResponse): LoginData {
  const envelope = isRecord(body) ? body : {};
  const data = isRecord(envelope.data) ? envelope.data : {};
  const code = envelope.code;

  if (status === 429 || code === 300110 || code === "300110") {
    const retryAfter = String(headers["retry-after"] ?? "").trim();
    const seconds = Number(retryAfter);
    if (/^\d+$/.test(retryAfter) && Number.isSafeInteger(seconds) && seconds > 0) {
      throw new LoginError("retryAfter", seconds);
    }
    throw new LoginError("limited");
  }
  if (status === 408) throw new LoginError("network");

  if (
    status < 200 ||
    status >= 300 ||
    envelope.success !== true ||
    (code != null && code !== 0 && code !== "0")
  ) {
    // 旧版本的登录业务码由多个失败场景共用，只识别明确的账号密码错误。
    const legacyCredentials =
      !data.reason_code &&
      [envelope.message, envelope.msg, envelope.error, data.message].some((value) =>
        ["账号或者密码错误", "账号或密码错误"].includes(text(value)),
      );
    if (data.reason_code === "INVALID_CREDENTIALS" || legacyCredentials) throw new LoginError("credentials");
    throw new LoginError();
  }

  if (
    !text(data.id) ||
    !text(data.access_token) ||
    !text(data.refresh_token) ||
    typeof data.user_access_level !== "string" ||
    !Array.isArray(data.user_access_type) ||
    !data.user_access_type.every((value) => typeof value === "string") ||
    (data.venue_id != null && (!Array.isArray(data.venue_id) || !data.venue_id.every(Number.isSafeInteger)))
  ) {
    throw new LoginError();
  }
  return {
    id: text(data.id),
    access_token: text(data.access_token),
    refresh_token: text(data.refresh_token),
    user_access_level: data.user_access_level,
    user_access_type: data.user_access_type,
    venue_id: data.venue_id ?? null,
  };
}

export function loginTransportError(code: string | undefined, offline: boolean): LoginError {
  if (offline || code === "ERR_NETWORK" || code === "ECONNABORTED" || code === "ETIMEDOUT") {
    return new LoginError("network");
  }
  return new LoginError();
}
