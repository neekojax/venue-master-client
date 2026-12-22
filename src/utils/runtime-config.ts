/** UAT 在页面启动时加载后端配置，其他环境使用各自的 Vite 配置。 */
export interface RuntimeConfig {
  /** 共享 cookie 的父域，如 ecohash-inc.com；空 = 按当前 host 存储 */
  cookieDomain?: string;
  /** 资产系统前端地址 */
  assetAppUrl?: string;
  /** 维修管理系统前端地址 */
  maintenanceAppUrl?: string;
  /** 部署环境（uat/prd），同一构建包可在不同环境使用 */
  env?: string;
}

declare global {
  interface Window {
    __RUNTIME_CONFIG__?: RuntimeConfig;
  }
}

/** 读后端下发的运行时配置；取不到时返回空对象（调用方自行兜底） */
export function getRuntimeConfig(): RuntimeConfig {
  if (import.meta.env.MODE === "uat" && typeof window !== "undefined") {
    return window.__RUNTIME_CONFIG__ || {};
  }
  return {};
}

/** 共享 cookie 域：后端配置优先，其次构建期 .env */
export function getCookieDomain(): string {
  return getRuntimeConfig().cookieDomain || import.meta.env.VITE_COOKIE_DOMAIN || "";
}

// UAT 构建包发布到正式环境时，后端未提供跳转地址也不能回退到 UAT 链接。
export function getAssetAppUrl(): string {
  const { assetAppUrl, env } = getRuntimeConfig();
  if (env === "prd") return assetAppUrl || "https://mining-asset.ecohash.com/";
  return assetAppUrl || import.meta.env.VITE_ASSET_APP_URL;
}

export function getMaintenanceAppUrl(): string {
  const { maintenanceAppUrl, env } = getRuntimeConfig();
  if (env === "prd") return maintenanceAppUrl || "https://mining-repair.ecohash.com/";
  return maintenanceAppUrl || import.meta.env.VITE_MAINTENANCE_APP_URL;
}
