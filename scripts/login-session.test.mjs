// 用实际 Axios 拦截器和独立的标签页模块测试刷新流程。所有请求只到内存适配器。
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import axios from "axios";
import ts from "typescript";

function compile(file) {
  const source = readFileSync(new URL("../src/" + file + ".ts", import.meta.url), "utf8");
  return new vm.Script(
    ts.transpileModule(source.replaceAll("import.meta.env.VITE_APP_API_URL", '"/admin-api"'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    { filename: file },
  );
}
const sessions = compile("helper/login-session");
const requests = compile("helper/axiosInstance");
const expired = { success: false, code: 200204 };
const revoked = { success: false, code: 200205 };
const renewed = { success: true, code: 0, data: { access_token: "access2", refresh_token: "refresh2" } };

function browser(respond, locks = true) {
  const cookies = new Map([
    ["access_token", "access1"],
    ["refresh_token", "refresh1"],
  ]);
  const storage = new Map([["ops_login_instance", "login1"]]);
  const redirects = [];
  const calls = [];
  let tail = Promise.resolve();
  const navigator = locks
    ? {
        locks: {
          request(_name, task) {
            const next = tail.then(task);
            tail = next.catch(() => {});
            return next;
          },
        },
      }
    : {};
  const adapter = async (config) => {
    const call = {
      url: config.url,
      token: config.headers.get("Authorization"),
      body: config.data && JSON.parse(config.data),
    };
    calls.push(call);
    return { status: 200, statusText: "OK", headers: {}, config, data: await respond(call) };
  };
  const transport = axios.create({ adapter });
  const imports = {
    axios: {
      create: (options) => axios.create({ ...options, adapter }),
      put: transport.put,
      post: transport.post,
    },
    "js-cookie": {
      get: (key) => cookies.get(key),
      set: (key, v) => cookies.set(key, v),
      remove: (key) => cookies.delete(key),
    },
    "@/components/event-bus": { emit: (_event, path) => redirects.push(path) },
    "@/constants/common": { ROUTE_PATHS: { login: "/login" }, getCookieDomain: () => "" },
    "@/locales": { t: (value) => value },
    "@/utils/account-preferences": { clearLoginSessionStorage: () => storage.clear() },
    "@/stores/modules/settings": { useSettingsStore: {} },
    "./auditAction": { actionHeaders: () => ({ "X-Action-ID": "test" }) },
  };
  function tab() {
    const modules = { ...imports };
    function load(script) {
      const exports = {};
      script.runInNewContext({
        exports,
        require: (key) => {
          assert.ok(key in modules, key);
          return modules[key];
        },
        navigator,
        location: { protocol: "https:" },
        localStorage: { getItem: (key) => storage.get(key) },
        Blob,
      });
      return exports;
    }
    const session = (modules["./login-session"] = load(sessions));
    return { session, client: load(requests).default };
  }
  return { tab, cookies, storage, redirects, calls };
}

const refreshPath = "passport/refresh-token";
test("两个标签页同时过期，只轮换一次，原请求各重试一次", async () => {
  const b = browser(({ url, token, body }) => {
    if (url === refreshPath) {
      assert.equal(body.refresh_token, "refresh1");
      assert.equal(token, undefined);
      return renewed;
    }
    return token === "Bearer access1" ? expired : { success: true, code: 0, data: token };
  });
  const tabs = [b.tab(), b.tab()];
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) => tabs[i % 2].client.get("report")));
  assert.ok(results.every((r) => r.data === "Bearer access2"));
  assert.equal(b.calls.filter((c) => c.url === refreshPath).length, 1);
  assert.equal(b.calls.length, 25);
  assert.equal(b.cookies.get("refresh_token"), "refresh2");
  assert.equal(b.redirects.length, 0);
});

test("刷新失败后所有等待者结束，清理两枚令牌，只跳转一次", { timeout: 2500 }, async () => {
  const b = browser(({ url }) => (url === refreshPath ? revoked : expired), false);
  const { client } = b.tab();
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => client.get("report")));
  assert.ok(results.every((r) => r.status === "rejected"));
  assert.equal(b.calls.length, 9);
  assert.equal(b.cookies.size, 0);
  assert.deepEqual(b.redirects, ["/login"]);
});

test("退出时等待正在进行的刷新，用轮换后的凭证注销，业务请求不再重放", async () => {
  const started = Promise.withResolvers();
  const result = Promise.withResolvers();
  const b = browser(({ url, body }) => {
    if (url === refreshPath) {
      started.resolve();
      return result.promise;
    }
    if (url === "passport/logout") {
      assert.equal(body.refresh_token, "refresh2");
      return { success: true, code: 0 };
    }
    return expired;
  });
  const { client, session } = b.tab();
  const request = assert.rejects(client.get("report"));
  await started.promise;
  const logout = session.logoutCurrent();
  result.resolve(renewed);
  await Promise.all([request, logout]);
  assert.equal(b.calls.length, 3);
  assert.equal(b.cookies.size, 0);
  assert.deepEqual(b.redirects, ["/login"]);
});

test("旧刷新响应不能覆盖新登录，不能替新账号重试原请求", async () => {
  const b = browser(({ url }) => {
    if (url !== refreshPath) return expired;
    b.storage.set("ops_login_instance", "different");
    b.cookies.set("access_token", "new-login");
    b.cookies.set("refresh_token", "new-login-refresh");
    return renewed;
  });
  await assert.rejects(b.tab().client.post("change", {}));
  assert.equal(b.cookies.get("refresh_token"), "new-login-refresh");
  assert.equal(b.calls.length, 2);
  assert.equal(b.redirects.length, 0);
});

test("刷新网络异常时保留登录，重试仍过期时停止循环", async () => {
  let offline = true;
  const b = browser(({ url }) => {
    if (url !== refreshPath) return expired;
    if (offline) throw new Error("transport");
    return renewed;
  });
  const { client } = b.tab();
  await assert.rejects(client.get("report"));
  assert.equal(b.cookies.get("refresh_token"), "refresh1");
  offline = false;
  await assert.rejects(client.get("report"));
  assert.equal(b.calls.length, 5);
  assert.equal(b.cookies.size, 0);
});

test("服务端撤销后直接结束会话，下载请求遇到过期 JSON 也能刷新", async () => {
  const b = browser(({ url, token }) => {
    if (url === refreshPath) return renewed;
    if (url === "report") return { success: false, code: 200101 };
    return token === "Bearer access1"
      ? new Blob([JSON.stringify(expired)], { type: "application/json" })
      : new Blob(["ok"]);
  });
  const { client } = b.tab();
  const file = await client.get("file", { responseType: "blob" });
  assert.equal(await file.data.text(), "ok");
  await assert.rejects(client.get("report"));
  assert.deepEqual(b.redirects, ["/login"]);
  assert.equal(b.calls.length, 4);
});

test("退出网络失败可以重试，重复点击只提交一次", async () => {
  let online = false;
  const b = browser(() => {
    if (!online) throw new Error("offline");
    return { success: true, code: 0 };
  });
  const { session } = b.tab();
  const first = session.logoutCurrent();
  assert.equal(first, session.logoutCurrent());
  await assert.rejects(first);
  assert.equal(b.cookies.get("refresh_token"), "refresh1");
  assert.equal(b.redirects.length, 0);
  online = true;
  await session.logoutCurrent();
  assert.equal(b.calls.length, 2);
  assert.equal(b.cookies.size, 0);
  assert.deepEqual(b.redirects, ["/login"]);
});

test("没有 Web Locks 时，退出遇到其他标签页的轮换，改用最新凭证注销", async () => {
  const b = browser(({ body }) => {
    if (body.refresh_token === "refresh1") {
      b.cookies.set("refresh_token", "refresh2");
      return revoked;
    }
    return { success: true, code: 0 };
  }, false);
  await b.tab().session.logoutCurrent();
  assert.deepEqual(
    b.calls.map((item) => item.body.refresh_token),
    ["refresh1", "refresh2"],
  );
  assert.equal(b.cookies.size, 0);
});
