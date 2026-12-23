import type { ReactNode } from "react";

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  children?: NavItem[];
}

export interface UtilityTool {
  id: string;
  name: string;
  icon: ReactNode;
  iconClass: string;
  url: string;
  description: string;
}

export interface ChartDataPoint {
  date: string;
  value: number;
}
