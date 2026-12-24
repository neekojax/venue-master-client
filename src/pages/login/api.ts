import { useState } from "react";
import axios from "axios";
import { loginTransportError, parseLoginResponse } from "./login-result";
import type { LoginField } from "./type";

import { actionHeaders } from "@/helper/auditAction";
import { fetchGet } from "@/helper/fetchHelper";

export function useLogin() {
  const [isPending, setIsPending] = useState(false);
  const mutate = async (data: LoginField) => {
    setIsPending(true);
    try {
      return await login(data);
    } finally {
      setIsPending(false);
    }
  };
  return { mutate, isPending };
}

export async function fetchCaptcha() {
  return await fetchGet("passport/captcha");
}

export async function login(data: LoginField) {
  // 登录页统一处理错误，保留 HTTP 状态和限流等待秒数。
  try {
    const response = await axios.post<unknown>("passport/login", data, {
      baseURL: import.meta.env.VITE_APP_API_URL,
      headers: actionHeaders(),
      timeout: 20000,
      validateStatus: () => true,
    });
    return parseLoginResponse(response);
  } catch (error) {
    if (axios.isAxiosError(error)) throw loginTransportError(error.code, !navigator.onLine);
    throw error;
  }
}
