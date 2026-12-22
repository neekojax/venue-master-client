// Review snapshots and committed audit rows use the same display values, but some
// fields (notably Status and SourceType) mean different things on different tables.
type Labels = Readonly<Record<string, string>>;
type Fields = Readonly<Record<string, Labels>>;

function lookup<T>(items: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(items, key) ? items[key] : undefined;
}

export const statuses: Record<string, string> = { pending: "待审核", approved: "已批准", rejected: "已驳回" };

export const reviewObjectNames: Labels = {
  venue: "场地",
  "mining-account": "矿池账户",
  "pool-change": "人工算力记录",
  "asset-source": "资产同步算力",
  "asset-pool-record": "资产接管算力",
  assignment: "人员授权",
  "role-access": "角色",
};
const actions: Labels = {
  create: "新增",
  update: "修改",
  delete: "删除",
  permissions: "修改权限",
  access: "修改权限和页面",
};
const specialOperations: Labels = {
  "mining-account.add-backup": "添加备用矿池",
  "venue.google-sheet": "修改 Google 表格配置",
  "venue.slack": "修改场地 Slack 配置",
  "role-access.delete": "停用角色",
  "role-access.permissions": "修改角色权限",
  "role-access.access": "修改角色权限和页面",
  "assignment.delete": "撤销人员授权",
};

function knownOperation(key: string) {
  const special = lookup(specialOperations, key);
  if (special) return special;
  const [kind, action, extra] = key.split(".");
  const objectName = lookup(reviewObjectNames, kind);
  const verb = lookup(actions, action);
  return objectName && verb && extra === undefined ? verb + objectName : undefined;
}

export function operationName(key: string) {
  if (key.startsWith("pool-change.transfer-")) {
    return (
      ({ create: "新增", update: "修改", delete: "删除" }[key.split("transfer-")[1]] ?? "") + "算力转入记录"
    );
  }
  const [kind, action] = key.split(".");
  return (
    knownOperation(key) ??
    (lookup(actions, action) ?? action ?? "") + (lookup(reviewObjectNames, kind) ?? kind)
  );
}

function binary(off: string, on: string): Labels {
  return { 0: off, 1: on, false: off, true: on };
}
const yesNo = binary("否", "是");
const enabled = binary("禁用", "启用");
const frequency = { isoverclocked: yesNo };
const account = {
  ...frequency,
  heatdissmode: { 0: "其他", 1: "风冷", 2: "水冷" },
  ownertype: { 0: "自营", 1: "客户", 2: "合资", 3: "转入" },
  status: { 0: "关机", 1: "活跃", 2: "已撤场", 3: "入库" },
};
const sheetModes = { 0: "关闭同步", 1: "定时同步", 2: "仅手动同步", 3: "继承组织默认" };
const venue = {
  faultsyncmode: sheetModes,
  eventsyncmode: sheetModes,
  operationmode: { 1: "代管", 2: "托管" },
};
const timeline = {
  ...frequency,
  iscloudpower: { 0: "正常", 1: "云算力", 2: "租赁算力（整条为租赁）", 3: "含租赁算力", 4: "待撤场" },
};
const assetTimeline = { ...timeline, sourcetype: { 1: "资产同步", 2: "手动调整" } };
const role = { status: enabled, builtin: yesNo, frontendconfigured: yesNo };
const admin = { status: enabled, isroot: yesNo };
const assignment = {
  enabled: binary("停用", "启用"),
  principaltype: { user: "人员账号", service: "服务账号" },
  domain: { "*": "全部组织" },
};
const permissionSwitch = { enabled };

const fieldsByObject: Readonly<Record<string, Fields>> = {
  "mining-account": account,
  mining_pools: account,
  venue,
  venue_info: venue,
  "pool-change": timeline,
  mining_pool_change_record: timeline,
  "asset-pool-record": assetTimeline,
  asset_mining_pool_change_record: assetTimeline,
  change_reviews: { status: statuses },
  "role-access": role,
  roles: role,
  authz_role_templates: role,
  admin,
  admins: admin,
  assignment,
  authz_role_assignments: assignment,
  authz_role_permissions: permissionSwitch,
  authz_role_frontend_routes: permissionSwitch,
  role_frontend_routes: permissionSwitch,
  role_api_permissions: permissionSwitch,
  role_business_permissions: permissionSwitch,
  user_api_permissions: permissionSwitch,
  user_business_permissions: permissionSwitch,
  authz_permissions: {
    status: enabled,
    risklevel: { low: "低", medium: "中", high: "高", critical: "严重" },
  },
  authz_endpoint_permissions: {
    status: enabled,
    publicmode: { protected: "需权限", public: "公开", hmac_read: "签名读", hmac_write: "签名写" },
  },
  frontend_routes: {
    status: enabled,
    routetype: { navigation: "目录", page: "页面", detail: "详情页" },
    requirementsconfigured: yesNo,
  },
  authz_frontend_requirements: {
    requirementtype: { any: "组内任一权限即可", all: "组内权限全部需要", authenticated: "登录即可访问" },
  },
  venue_machine_stats: { sourcetype: { 1: "AntSentry", 2: "挖易" } },
  asset_site_info: { assetswitchenabled: binary("未开启", "已开启") },
  daily_report_snapshots: { reporttype: { venue: "运营日报", account: "账户日报" } },
  hosting_record: {
    isinconsignment: {
      0: "托管",
      1: "寄售",
      2: "存售",
      3: "托管（参与分润与折扣）",
      false: "否",
      true: "是",
    },
  },
  event_log: {
    issleep: binary("未休眠", "已休眠"),
    isdeleted: yesNo,
    ismirrored: yesNo,
    losscalculationstatus: {
      not_required: "无需计算",
      pending: "待计算",
      processing: "计算中",
      completed: "已完成",
      failed: "计算失败",
    },
  },
  event_sync_route: permissionSwitch,
  event_sync_relation: { syncstatus: { synced: "已同步", deleted: "已删除" } },
  abnormal_data_management: {
    status: { pending: "待排查", monitoring: "观察中", resolved: "处理中", fixed: "已修复" },
  },
  other_pool_machine_anomalies: {
    ruletype: {
      1: "自有SN当前跑其他矿工号",
      2: "非自有或未知SN历史跑我方、当前跑其他",
      3: "无SN按MAC历史跑我方、当前跑其他",
    },
  },
};

export function enumValueLabel(object: string, field: string, value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return;
  const table =
    object
      .split(".")
      .pop()
      ?.replace(/^lakego_/, "") ?? object;
  const key = field.replace(/_/g, "").toLowerCase();
  if (table === "change_reviews" && key === "operation" && typeof value === "string")
    return knownOperation(value);
  const fields = lookup(fieldsByObject, table);
  const labels = fields && lookup(fields, key);
  return labels && lookup(labels, String(value));
}
