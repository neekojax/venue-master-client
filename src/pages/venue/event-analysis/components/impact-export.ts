import ExcelJS from "exceljs";
import { saveAs } from "file-saver";
import { toPng } from "html-to-image";
import echarts from "@/components/react-echarts/library";
import { eventTypes, type ImpactMode } from "./impact";
import type { SiteData } from "./types";

import { t } from "@/locales";

export async function exportTable(venues: SiteData[], viewMode: ImpactMode, period: string) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(t("事件影响分析"));
  const headers = [
    t("场地名称"),
    t("限电影响算力 (T)"),
    t("限电影响算力 (%)"),
    t("高温影响算力 (T)"),
    t("高温影响算力 (%)"),
    t("电力影响算力 (T)"),
    t("电力影响占比 (%)"),
    t("设备故障影响算力 (T)"),
    t("设备故障影响占比 (%)"),
    t("网络影响算力 (T)"),
    t("网络影响占比 (%)"),
    t("极端天气影响算力 (T)"),
    t("极端天气影响占比 (%)"),
    t("日常维护影响算力 (T)"),
    t("日常维护影响占比 (%)"),
    t("低功耗影响算力 (T)"),
    t("低功耗影响占比 (%)"),
    t("其他影响算力 (T)"),
    t("其他影响占比 (%)"),
  ];

  worksheet.addRow(headers);
  for (const venue of venues) {
    const row = worksheet.addRow([
      venue.venue_name,
      ...eventTypes.flatMap((type) => [
        venue[`${type}_hashrate`] || 0,
        (venue[`${type}_rate`] || 0).toFixed(2) + "%",
      ]),
    ]);
    eventTypes.forEach((type, index) => {
      if (venue[`${type}_rate`] > 1) {
        const cell = row.getCell(3 + index * 2);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFC7CE" } };
        cell.font = { bold: true };
      }
    });
  }
  headers.forEach((header, i) => {
    const column = worksheet.getColumn(i + 1);
    let maxLength = header.length;
    column.eachCell({ includeEmpty: true }, (cell) => {
      const cellValue = cell.value ? String(cell.value) : "";
      maxLength = Math.max(maxLength, cellValue.length);
    });
    column.width = Math.max(10, maxLength + 2);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const fileName = t("事件影响_{{viewMode}}_{{value}}.xlsx", {
    viewMode,
    value: period,
  });
  saveAs(new Blob([buffer]), fileName);
}

export async function exportImage(node: HTMLDivElement, viewMode: ImpactMode, period: string) {
  // 在屏幕外按完整表宽排版，不改变用户的滚动位置和筛选结果。
  const frame = document.createElement("div");
  frame.className = "impact-view";
  frame.inert = true;
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${Math.max(1320, node.clientWidth)}px`;
  const report = node.cloneNode(true) as HTMLDivElement;
  const title = document.createElement("strong");
  title.textContent = `${t("事件影响分析")} · ${period}`;
  report.prepend(title);
  report.style.padding = "16px";
  frame.append(report);
  document.body.append(frame);
  let chart: echarts.ECharts | undefined;
  try {
    // cloneNode 不复制 canvas 像素，按导出宽度重绘当前页，也避免带上悬浮提示。
    const source = node.querySelector<HTMLElement>(".impact-bars");
    const option = source && echarts.getInstanceByDom(source)?.getOption();
    if (option) {
      const container = document.createElement("div");
      container.className = "impact-bars";
      report.querySelector(".impact-bars")?.replaceWith(container);
      chart = echarts.init(container, undefined, { devicePixelRatio: 2 });
      chart.setOption(option);
    }
    const link = document.createElement("a");
    link.download = t("事件影响_图片_{{viewMode}}_{{value}}.png", { viewMode, value: period });
    link.href = await toPng(report, { backgroundColor: "#ffffff", pixelRatio: 2, cacheBust: true });
    link.click();
  } finally {
    chart?.dispose();
    frame.remove();
  }
}
