import assert from "node:assert/strict";
import test from "node:test";
import { LoginError, loginTransportError, parseLoginResponse } from "../src/pages/login/login-result.ts";

const generic = "登录失败，请重试";
const credentials = "账号或密码错误";
const network = "网络异常，请重试";

function failure(data, status = 200, headers = {}) {
  try {
    parseLoginResponse({ status, data, headers });
  } catch (error) {
    assert.ok(error instanceof LoginError);
    return error;
  }
  assert.fail("Expected login failure");
}

test("只在明确凭证错误时提示账号或密码错误，兼容旧版返回", () => {
  for (const body of [
    { success: false, data: { reason_code: "INVALID_CREDENTIALS" } },
    { code: 100100, message: "账号或者密码错误" },
    { msg: "账号或密码错误" },
    { message: "操作失败", error: "账号或者密码错误" },
  ]) {
    assert.equal(failure(body).message, credentials);
  }
  assert.equal(failure({ success: false, code: 100100 }).message, generic);
  assert.equal(
    failure({ message: credentials, data: { reason_code: "ACCOUNT_LOOKUP_FAILED" } }).message,
    generic,
  );
});

test("登录服务、权限、网关和无效响应统一短提示，不显示原始响应和请求编号", () => {
  for (const reason_code of [
    "ACCOUNT_LOOKUP_FAILED",
    "PERMISSIONS_FAILED",
    "VENUES_FAILED",
    "USER_ROLES_FAILED",
    "ROLE_DETAILS_FAILED",
    "ACCESS_TOKEN_FAILED",
    "REFRESH_TOKEN_FAILED",
    "INVALID_REQUEST",
  ]) {
    const error = failure({
      success: false,
      code: 100100,
      message: "内部错误",
      data: { reason_code, request_id: "test-request" },
    });
    assert.equal(error.message, generic);
    assert.doesNotMatch(JSON.stringify(error), /test-request|FAILED/);
  }
  for (const value of [
    null,
    undefined,
    "",
    " ",
    "<html>error</html>",
    {},
    "not-json",
    { message: "登录成功" },
    { error: "SQL error" },
    { message: "操作失败" },
  ]) {
    assert.equal(failure(value).message, generic);
  }
  for (const status of [400, 401, 403, 404, 405, 500, 502, 503, 504]) {
    assert.equal(failure({ message: "审计服务暂不可用" }, status).message, generic);
  }
});

test("断网、连接失败和请求超时使用同一句提示", () => {
  assert.equal(loginTransportError(undefined, true).message, network);
  for (const code of ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT"]) {
    assert.equal(loginTransportError(code, false).message, network);
  }
  assert.equal(failure({}, 408).message, network);
  assert.equal(loginTransportError("ERR_BAD_OPTION", false).message, generic);
});

test("限流使用有效的等待秒数，缺失或异常时不显示秒数", () => {
  for (const [status, code] of [
    [429, undefined],
    [200, 300110],
    [200, "300110"],
  ]) {
    const error = failure({ code }, status, { "retry-after": "30" });
    assert.equal(error.message, "登录过于频繁，{{seconds}} 秒后重试");
    assert.equal(error.seconds, 30);
  }
  for (const value of [undefined, "", "0", "-1", "1.5", "1e3", "later"]) {
    const error = failure(null, 429, { "retry-after": value });
    assert.equal(error.message, "登录过于频繁，请稍后重试");
    assert.equal(error.seconds, undefined);
  }
});

test("仅接受完整的登录结果，凭证不进入错误信息", () => {
  const data = {
    id: "demo",
    access_token: "private-access",
    refresh_token: "private-refresh",
    user_access_level: "default",
    user_access_type: ["NS"],
    venue_id: null,
  };
  for (const code of [0, "0"]) {
    assert.deepEqual(parseLoginResponse({ status: 200, data: { success: true, code, data } }), data);
  }
  for (const key of ["id", "access_token", "refresh_token", "user_access_level", "user_access_type"]) {
    const error = failure({ success: true, code: 0, data: { ...data, [key]: undefined } });
    assert.equal(error.message, generic);
    assert.doesNotMatch(JSON.stringify(error), /private-/);
  }
  assert.equal(failure({ success: false, data }).message, generic);
  assert.equal(failure({ success: true, code: "100100", data }).message, generic);
});
