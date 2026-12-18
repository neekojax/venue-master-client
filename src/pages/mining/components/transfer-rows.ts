type VenueRow = {
  venue_id: number;
  operation_mode?: number;
  pool_category?: string;
  pool_type?: string;
};

// 在分页之后计算跨度。跨页、搜索只剩一个账户或按算力排序打散同场地时，仍各自显示场地。
export function spanVenueRows<T extends VenueRow>(rows: T[], pageSize = rows.length) {
  const page = rows.map((row) => ({ ...row, venueRowSpan: 1 }));
  for (let i = 0; i < page.length; ) {
    const first = page[i];
    let end = i + 1;
    while (
      end < page.length &&
      end % pageSize !== 0 &&
      first.venue_id > 0 &&
      page[end].venue_id === first.venue_id &&
      page[end].pool_type === first.pool_type &&
      page[end].pool_category === first.pool_category &&
      page[end].operation_mode === first.operation_mode
    ) {
      page[end].venueRowSpan = 0;
      end++;
    }
    first.venueRowSpan = end - i;
    i = end;
  }
  return page;
}

export function venueCell(row: { venueRowSpan?: number }) {
  return { rowSpan: row.venueRowSpan ?? 1, style: { verticalAlign: "middle" } };
}
