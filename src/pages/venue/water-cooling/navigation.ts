import { Activity, Bell, Cpu, LayoutDashboard, LineChart } from "lucide-react";
import { ROUTE_PATHS } from "@/constants/common";

// Keep the active monitor section on refresh without adding a browser history entry per tab.
export const coolingSections = [
  { key: "overview", title: "监控总览", icon: LayoutDashboard },
  { key: "points", title: "点位监测", icon: Cpu },
  { key: "alarms", title: "告警中心", icon: Bell },
  { key: "trends", title: "历史趋势", icon: LineChart },
  { key: "sync", title: "采集与同步", icon: Activity },
] as const;

export type CoolingTab = (typeof coolingSections)[number]["key"];

export function coolingSection(search: string) {
  const key = new URLSearchParams(search).get("tab");
  return coolingSections.find((section) => section.key === key) ?? coolingSections[0];
}

export function coolingLink(key: CoolingTab) {
  return ROUTE_PATHS.waterCooling + (key === "overview" ? "" : `?tab=${key}`);
}
