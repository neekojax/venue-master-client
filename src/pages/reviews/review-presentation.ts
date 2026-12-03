import { ROUTE_PATHS } from "@/constants/common";

export interface ObjectContext {
  venue_name?: string;
  pool_name?: string;
  principal_name?: string;
  role_name?: string;
}
export interface Review {
  id: number;
  operation: string;
  organization: string;
  previous_org?: string;
  applicant: string;
  applicant_name?: string;
  reviewer: string;
  reviewer_name?: string;
  before_context?: ObjectContext;
  after_context?: ObjectContext;
  status: string;
  created_at: string;
  decided_at?: string;
  result_unread?: boolean;
  before: unknown;
  after: unknown;
  target_id: number;
  comment: string;
}
const names: Record<string, string> = {
  venue: "场地",
  "mining-account": "矿池账户",
  "pool-change": "人工算力记录",
  "asset-source": "资产同步算力",
  "asset-pool-record": "资产接管算力",
  assignment: "人员授权",
  "role-access": "角色",
};
const actions: Record<string, string> = {
  create: "新增",
  update: "修改",
  delete: "删除",
  permissions: "修改权限",
  access: "修改权限和页面",
};
export const statuses: Record<string, string> = { pending: "待审核", approved: "已批准", rejected: "已驳回" };
export function operationName(key: string) {
  const [kind, action] = key.split(".");
  if (key === "mining-account.add-backup") return "添加备用矿池";
  if (key === "venue.slack") return "修改场地 Slack 配置";
  if (key === "role-access.delete") return "停用角色";
  if (key === "role-access.permissions") return "修改角色权限";
  if (key === "role-access.access") return "修改角色权限和页面";
  if (key === "assignment.delete") return "撤销人员授权";
  return (actions[action] ?? action ?? "") + (names[kind] ?? kind);
}
type Fields = Record<string, unknown>;
function record(value: unknown): Fields {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Fields) : {};
}
const fieldNames: Record<string, string> = {
  venue_name: "场地名称",
  venue_id: "场地",
  venue_code: "场地编号",
  venue_type: "场地组织",
  address: "地址",
  latitude: "纬度",
  longitude: "经度",
  agent_key: "代理密钥",
  miner_type: "托管机型",
  slack_channel_id: "Slack 频道",
  onsite_ops_slack_id: "现场运维 Slack ID",
  operation_mode: "运营属性",
  customer: "客户",
  api_prefix: "API 前缀",
  pool_name: "矿池子账户",
  pool_id: "矿池账户",
  pool_type: "账户组织",
  pool_category: "矿池类别",
  owner_type: "账户归属",
  site_id: "资产场地 ID",
  theoretical_hashrate: "理论算力",
  hosted_machine: "托管台数",
  country: "国家或地区",
  link: "观察链接",
  status: "状态",
  heat_diss_mode: "散热模式",
  is_overclocked: "是否变频",
  overclock_hashrate_per_machine: "变频后单机算力",
  sort_order: "排序",
  basic_hosting_fee: "基础托管费",
  energy_ratio: "能耗比",
  start_time: "开始时间",
  end_time: "结束时间",
  hashrate_changed_at: "算力变更时间",
  updated_at: "更新时间",
  leased_power: "租赁算力",
  is_cloud_power: "算力类型",
  asset_record_id: "资产源记录编号",
  source_updated_at: "源记录更新时间",
  base_record_id: "基础记录编号",
  source_type: "来源类型",
  id: "记录编号",
  principal_id: "授权对象",
  principal_type: "对象类型",
  role_template_id: "岗位角色",
  domain: "授权组织",
  enabled: "授权状态",
  permission_keys: "权限项",
  frontend_route_ids: "前端页面 ID",
  name: "角色名称",
  description: "说明",
};
const yesNo = ["否", "是"];
const labels: Record<string, string[]> = {
  owner_type: ["自营", "客户", "合资"],
  heat_diss_mode: ["其他", "风冷", "水冷"],
  is_overclocked: yesNo,
  enabled: ["停用", "启用"],
  operation_mode: ["", "代管", "托管"],
  source_type: ["", "资产同步", "人工调整"],
  is_cloud_power: ["普通算力", "云算力", "租赁算力", "含租赁算力", "待撤场"],
};
function valueText(key: string, value: unknown, kind: string, ctx?: ObjectContext): string {
  if (value === undefined) return "—";
  if (value === null) return "未设置";
  if (value === "") return "空字符串";
  if (Array.isArray(value)) return value.length ? value.join("、") : "无";
  if (typeof value === "boolean") return value ? "是" : "否";
  if (key === "venue_id") return ctx?.venue_name || "场地名称未找到";
  if (key === "pool_id") return ctx?.pool_name || "子账户号未记录";
  if (key === "role_template_id" && ctx?.role_name) return ctx.role_name;
  if (key === "principal_id" && ctx?.principal_name) return ctx.principal_name;
  if (key === "principal_type" && value === "user") return "人员账号";
  if (key === "domain" && value === "*") return "全部组织";
  if (typeof value === "number") {
    if (key === "hosted_machine") return value + " 台";
    if (key === "leased_power") return value + " PH/s";
    if (key === "overclock_hashrate_per_machine") return value + " TH/s";
    if (key === "theoretical_hashrate") return value + (kind.startsWith("asset-") ? " TH/s" : " PH/s");
    if (key === "status")
      return (
        (kind === "mining-account" ? ["关机", "活跃", "已撤场", "入库"] : ["停用", "启用"])[value] ??
        String(value)
      );
    if (labels[key]?.[value]) return labels[key][value];
  }
  return String(value);
}
function first(value: unknown) {
  return record(Array.isArray(value) ? value[0] : value);
}
function sourceBefore(r: Review) {
  const before = record(r.before);
  return r.operation.startsWith("asset-source.") && "source_record" in before
    ? before.source_record
    : r.before;
}
// 优先使用该侧快照。仅当场地 ID 相同，历史记录才可借用另一侧已知的名称。
function venueContexts(r: Review): [ObjectContext, ObjectContext] {
  const sides = [first(sourceBefore(r)), first(r.after)];
  const contexts = [r.before_context, r.after_context];
  const names = sides.map((v, i) => {
    const nested = record(v.venue_info);
    const nestedName = !nested.id || nested.id === v.venue_id ? nested.venue_name : undefined;
    return [v.venue_name, nestedName, contexts[i]?.venue_name]
      .find((name): name is string => typeof name === "string" && !!name.trim())
      ?.trim();
  });
  if (sides[0].venue_id && sides[0].venue_id === sides[1].venue_id) {
    names[0] ??= names[1];
    names[1] ??= names[0];
  }
  return [
    { ...contexts[0], venue_name: names[0] },
    { ...contexts[1], venue_name: names[1] },
  ];
}
export function subject(r: Review): string {
  const [kind] = r.operation.split(".");
  const [before, after] = venueContexts(r);
  for (const [raw, ctx] of [
    [r.after, after],
    [sourceBefore(r), before],
  ] as const) {
    const v = first(raw);
    if (!Object.keys(v).length) continue;
    const venue = ctx.venue_name || (v.venue_id ? "场地名称未找到" : "");
    const pool = v.pool_name || ctx?.pool_name || (v.pool_id ? "子账户号未记录" : "");
    if (kind === "assignment" && v.principal_id)
      return [
        ctx?.principal_name || v.principal_id,
        ctx?.role_name || v.role_template_id,
        v.domain === "*" ? "全部组织" : v.domain,
      ]
        .filter(Boolean)
        .join(" · ");
    if (kind === "role-access")
      return String(record(record(r.before).role).name || v.role_template_id || "角色");
    const at = v.start_time || v.hashrate_changed_at;
    const parts = [venue, pool, at].filter(Boolean);
    if (parts.length) return parts.join(" · ");
  }
  if (kind === "venue") return "场地名称未找到";
  if (kind === "mining-account") return "子账户号未记录";
  return r.target_id ? (names[kind] || "记录") + " #" + r.target_id : "申请未记录对象名称";
}

type DifferenceScope = { group: string; recordKey?: string; poolCategory?: string };
export type Difference = DifferenceScope & { fieldKey: string; field: string; before: string; after: string };
export function differences(r: Review): Difference[] {
  const [kind, action] = r.operation.split(".");
  const result: Difference[] = [];
  const [oldContext, newContext] = venueContexts(r);
  function compare(before: Fields, after: Fields, scope: DifferenceScope = { group: "" }) {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const a = before[key],
        b = after[key];
      if (a === b || key === "venue_info" || (key === "id" && (!a || !b))) continue;
      // 当前组织由工作区决定。只有业务对象确实换组织时才列入字段差异。
      if ((key === "pool_type" || key === "venue_type") && (!a || !b)) continue;
      if (
        (key === "updated_at" || key === "source_updated_at") &&
        [a, b].every((v) => !v || String(v).startsWith("0001-01-01"))
      )
        continue;
      if (Array.isArray(a) || Array.isArray(b)) {
        // 权限和页面是集合。显示增减的具体项，不把数组顺序当作变更。
        const old = new Set(Array.isArray(a) ? a : []),
          next = new Set(Array.isArray(b) ? b : []);
        const removed = [...old].filter((x) => !next.has(x)),
          added = [...next].filter((x) => !old.has(x));
        if (removed.length || added.length)
          result.push({
            ...scope,
            fieldKey: key,
            field: fieldNames[key] ?? key,
            before: removed.length ? "移除 " + removed.join("、") : "—",
            after: added.length ? "加入 " + added.join("、") : "—",
          });
      } else if ((a && typeof a === "object") || (b && typeof b === "object")) {
        compare(record(a), record(b), {
          ...scope,
          group: [scope.group, fieldNames[key] ?? key].filter(Boolean).join(" · "),
        });
      } else {
        result.push({
          ...scope,
          fieldKey: key,
          field: fieldNames[key] ?? key,
          before: valueText(key, a, kind, oldContext),
          after: valueText(key, b, kind, newContext),
        });
      }
    }
  }
  if (kind === "mining-account") {
    // 同一申请可同时影响主备账户。已有记录按主键对齐，新建记录按主备类别区分。
    function accounts(raw: unknown) {
      const entries = Array.isArray(raw) ? raw : raw ? [raw] : [];
      return new Map(
        entries.map((x, i) => {
          const v = record(x);
          return [String(v.id || v.pool_category || i), v] as const;
        }),
      );
    }
    const before = accounts(r.before),
      after = accounts(r.after);
    const keys = new Set([...before.keys(), ...after.keys()]);
    for (const id of keys) {
      const old = before.get(id),
        next = after.get(id);
      // 从该条记录自身的快照取子账户号，删除时沿用原名。主备池可同名，行键仍按各自记录区分。
      const name = [next?.pool_name, old?.pool_name].find(
        (v): v is string => typeof v === "string" && !!v.trim(),
      );
      const category = next?.pool_category || old?.pool_category;
      compare(old ?? {}, next ?? {}, {
        group: name?.trim() || "子账户号未记录",
        recordKey: id,
        poolCategory: keys.size > 1 && typeof category === "string" ? category : undefined,
      });
    }
  } else if (kind === "role-access") {
    const old = record(r.before),
      role = record(old.role),
      req = record(record(r.after).request);
    if (action === "delete") compare({ status: role.status }, { status: 0 });
    else if (action === "update")
      compare(
        { name: role.name, description: role.description, status: role.status },
        { name: req.name, description: req.description, status: req.status },
      );
    else {
      const keys = action === "permissions" ? ["permission_keys"] : ["permission_keys", "frontend_route_ids"];
      for (const key of keys) compare({ [key]: old[key] ?? [] }, { [key]: req[key] ?? [] });
    }
  } else if (kind === "assignment") {
    const old = record(r.before),
      next = record(r.after);
    for (const key of ["principal_type", "principal_id", "role_template_id", "domain", "enabled"]) {
      compare({ [key]: old.id ? old[key] : undefined }, { [key]: next[key] });
    }
  } else compare(record(sourceBefore(r)), record(r.after));
  return result;
}
export function changeSummary(rows: Difference[]) {
  if (!rows.length) return "快照未记录字段差异";
  const first = rows[0];
  const same = rows.every(
    (x) => x.field === first.field && x.before === first.before && x.after === first.after,
  );
  const detail = first.field + " " + first.before + " → " + first.after;
  if (same)
    return rows.length > 1
      ? detail + "（" + [...new Set(rows.map((x) => x.group))].join("、") + "）"
      : detail;
  return detail + " 等 " + rows.length + " 项";
}

export function noticeSummary(row: Review) {
  // 优先展示托管规模、算力及生效时间等业务差异，主备池相同变更合并显示。
  const priority = ["托管台数", "理论算力", "状态", "开始时间", "结束时间", "矿池子账户", "场地名称"];
  const rank = (field: string) => {
    const i = priority.indexOf(field);
    return i < 0 ? priority.length : i;
  };
  const changes = differences(row).sort((a, b) => rank(a.field) - rank(b.field));
  return changeSummary(changes);
}

export function relatedPage(
  row: Review,
  org: string,
): { path: string; search?: string; label: string } | undefined {
  const [kind, action] = row.operation.split(".");
  if (kind === "mining-account") {
    const applied = row.status === "approved";
    // 账户列表展示已生效的记录，待审改名、迁移场地时仍应定位原账户。
    if ((action === "create" && !applied) || (action === "delete" && applied)) return;
    const account = first(applied ? row.after : row.before);
    const accountOrg =
      account.pool_type || (applied ? row.organization : row.previous_org || row.organization);
    const poolId = Number(row.target_id || account.id);
    if (accountOrg !== org || !Number.isSafeInteger(poolId) || poolId <= 0) return;
    const category = account.pool_category;
    if (category !== "主矿池" && category !== "备用矿池") return;
    return {
      path: ROUTE_PATHS.miningSetting,
      search: new URLSearchParams({
        organization: org,
        poolCategory: category,
        poolId: String(poolId),
      }).toString(),
      label: "在账户列表中查看",
    };
  }
  let current = first(org === row.organization && action !== "delete" ? row.after : sourceBefore(row));
  if (!Object.keys(current).length) current = first(sourceBefore(row));
  if (kind === "venue") return { path: ROUTE_PATHS.venueSetting, label: "查看场地列表" };
  if (kind === "pool-change" || kind === "asset-pool-record") {
    const pool = Number(current.pool_id);
    const venue = Number(current.venue_id);
    if (pool > 0 && venue > 0) {
      return { path: ROUTE_PATHS.miningDetail(venue, pool), label: "查看关联子账户" };
    }
    return { path: ROUTE_PATHS.miningSetting, label: "查看账户列表" };
  }
  if (kind === "asset-source") return { path: ROUTE_PATHS.assetHashrateHistory, label: "查看资产变更历史" };
}
