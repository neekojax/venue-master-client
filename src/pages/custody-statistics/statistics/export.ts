import { saveAs } from "file-saver";
import { type FeeMode, type FeeRecord, priceRanges } from "./fees";

import { t } from "@/locales";

// 导出当前筛选下所有页的完整明细，延续原 CSV 列顺序和精度。
const fields: [keyof FeeRecord, string][] = [
  ["venue_name", "场地名"],
  ["hash", "24h算力"],
  ["income_btc", "收益BTC"],
  ["total_income_usd", "收益USD"],
  ["net_income", "净USD"],
  ["managed_unit_price", "单价($/kwh)"],
  ["power_consumption", "预估功耗"],
  ["nominal_power_consumption", "额定功耗"],
  ["power_consumption_diff", "功耗差异"],
  ["total_hosting_fee", "总托管费"],
  ["hosting_fee_ratio", "托管费占比"],
  ["discount_status", "折扣状态"],
  ["discount_price", "折扣价格"],
  ["discount_hosting_fee_ratio", "折扣托管费占比"],
  ["discount_cost_ratio", "折扣成本占比"],
  ["downclock_discount", "降频后折扣"],
  ["downclock_discount_hosting_fee_ratio", "降频后托管费占比"],
  ["downclock_discount_cost_ratio", "降频后成本比"],
  ["shutdown_price", "关机币价"],
  ["downclock_price_ranges", "降频价格区间"],
  ["downclock_before_profit", "降频前利润"],
  ["downclock_after_profit", "降频后利润"],
  ["period_type", "统计周期"],
  ["date", "收益日期"],
];

function escapeCell(text: string) {
  return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

export async function exportFees(rows: FeeRecord[], mode: FeeMode, period: string, format: "xlsx" | "csv") {
  const columns = fields
    .filter(([key]) => mode === "day" || key !== "date")
    .map(([key, title]) => ({
      key,
      title: mode === "month" && key === "hash" ? t("累计算力") : t(title),
      percent: key.endsWith("_ratio") || key.endsWith("_diff"),
      digits: key === "income_btc" ? 8 : 4,
    }));
  const data = rows.map((row) =>
    columns.map(({ key }) =>
      key === "downclock_price_ranges" ? priceRanges(row.downclock_price_ranges) : (row[key] ?? ""),
    ),
  );
  const header = columns.map((col) => col.title);
  const name = t("费用统计") + "_" + period;
  if (format === "csv") {
    const lines = data.map((values) =>
      values
        .map((value, index) => {
          const { percent, digits } = columns[index];
          if (typeof value === "number") return value.toFixed(digits) + (percent ? "%" : "");
          return escapeCell(/^[=+@\-\t\r]/.test(value) ? "'" + value : value);
        })
        .join(","),
    );
    saveAs(
      new Blob(["\uFEFF", [header.map(escapeCell).join(","), ...lines].join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
      name + ".csv",
    );
    return;
  }
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(t("费用明细"), { views: [{ state: "frozen", xSplit: 1, ySplit: 1 }] });
  sheet.addRow(header);
  columns.forEach(({ title, key, percent, digits }, index) => {
    const column = sheet.getColumn(index + 1);
    column.width = Math.max(
      key === "venue_name" || key === "downclock_price_ranges" ? 34 : 19,
      title.length * 1.5 + 5,
    );
    column.numFmt = percent ? "0.0000%" : "#,##0." + "0".repeat(digits);
  });
  const first = sheet.getRow(1);
  first.height = 24;
  first.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF2FF" } };
  first.font = { bold: true, color: { argb: "FF173960" } };
  data.forEach((values) =>
    sheet.addRow(
      values.map((value, i) => (columns[i].percent && typeof value === "number" ? value / 100 : value)),
    ),
  );
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  saveAs(new Blob([await book.xlsx.writeBuffer()]), name + ".xlsx");
}
