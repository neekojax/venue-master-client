import type { TransferRule } from "../type";

// 展示和筛选使用当日角色，编辑仍提交账户原有归属。备用链接按主账户判断方向。
export function displayOwnerType(row: {
  owner_type?: number;
  pool_id?: number;
  transfer_master_id?: number;
  transfers?: TransferRule[];
}) {
  const masterId = Number(row.transfer_master_id ?? row.pool_id);
  return row.transfers?.some((r) => r.target_pool_id === masterId) ? 3 : Number(row.owner_type ?? 2);
}

type VenueRow = {
  venue_id: number;
  operation_mode?: number;
  pool_category?: string;
  pool_type?: string;
};

type TransferRow = VenueRow & {
  pool_id?: number;
  transfer_master_id?: number;
  transfers?: TransferRule[];
};

// 先在当前筛选结果中找来源。只按主账户 ID 配对，不能把同场地的其他账户或被筛掉的来源带进来。
export function transferPage<T extends TransferRow>(
  rows: T[],
  current: number,
  pageSize: number,
  sortBySource = false,
) {
  const sources = new Map<string, T>();
  const key = (row: T, id: number) =>
    JSON.stringify([row.pool_type, row.venue_id, row.pool_category, row.operation_mode, id]);
  for (const row of rows) {
    const id = Number(row.transfer_master_id ?? row.pool_id);
    if (row.venue_id > 0 && id > 0 && row.transfers?.some((rule) => rule.source_pool_id === id)) {
      sources.set(key(row, id), row);
    }
  }

  return groupedPage(rows, current, pageSize, sortBySource, (row) => {
    const id = Number(row.transfer_master_id ?? row.pool_id);
    const incoming = row.transfers?.find((rule) => rule.target_pool_id === id);
    return incoming && sources.get(key(row, incoming.source_pool_id));
  });
}

type DailyTransferRow = {
  venue_id: number;
  accountName: string;
  ownerType: number;
  transfer?: { related_accounts: string[] };
};

// 日报只提供当天的关联账户名，按同场地双向关系配对，不借用今天的主备或转入配置。
export function dailyTransferPage<T extends DailyTransferRow>(
  rows: T[],
  current: number,
  pageSize: number,
  sortBySource = false,
) {
  const visible = new Map(rows.map((row) => [row.venue_id + "-" + row.accountName, row]));
  return groupedPage(rows, current, pageSize, sortBySource, (row) => {
    const names = row.transfer?.related_accounts;
    if (row.venue_id <= 0 || row.ownerType !== 3 || names?.length !== 1) return;
    const source = visible.get(row.venue_id + "-" + names[0]);
    if (source && source.ownerType !== 3 && source.transfer?.related_accounts?.includes(row.accountName)) {
      return source;
    }
  });
}

function groupedPage<T>(
  rows: T[],
  current: number,
  pageSize: number,
  sortBySource: boolean,
  sourceOf: (row: T) => T | undefined,
) {
  if (!Number.isInteger(pageSize) || pageSize <= 0) throw new RangeError("Invalid page size");
  // 组的位置沿用最先出现的成员。即使接收方排在前面，也先展示来源，再展示各接收方。
  const groups = new Map<T, T[]>();
  for (const row of rows) {
    const head = sourceOf(row) ?? row;
    const group = groups.get(head) ?? [head];
    if (head !== row) group.push(row);
    groups.set(head, group);
  }
  // 指标排序以来源账户的位置为准，接收方仍紧随其后。
  const ordered = sortBySource
    ? rows.filter((row) => groups.has(row)).map((row) => groups.get(row)!)
    : groups.values();

  // 整组放不下时从下一页开始。只有单个来源关联的账户超过一页时才拆分，每页重新显示场地。
  const pages: (T & { venueRowSpan: number })[][] = [[]];
  let page = pages[0];
  for (const group of ordered) {
    for (let start = 0; start < group.length; start += pageSize) {
      const part = group.slice(start, start + pageSize);
      if (page.length + part.length > pageSize) {
        page = [];
        pages.push(page);
      }
      part.forEach((row, index) => page.push({ ...row, venueRowSpan: index === 0 ? part.length : 0 }));
    }
  }
  const pageNumber = Math.max(1, Math.min(current, pages.length));
  return {
    rows: pages[pageNumber - 1],
    current: pageNumber,
    // Ant Design 按固定页长计算页码，空余位置只用于分页，界面总数仍显示筛选后的账户数。
    paginationTotal: (pages.length - 1) * pageSize + page.length,
  };
}

export function venueCell(row: { venueRowSpan?: number }) {
  return { rowSpan: row.venueRowSpan ?? 1, style: { verticalAlign: "middle" } };
}
