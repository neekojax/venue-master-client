import { useState } from "react";
import { useTheme } from "@/components/theme-provider";

const preferenceKey = "flowkeeper.monitor.appearance";
type Preference = "operations" | "light" | "dark";

function resolvePreference(value: string | null): Preference {
  return value === "light" || value === "dark" ? value : "operations";
}

export function useCoolingTheme() {
  const { isDarkMode } = useTheme();
  const [preference, setPreference] = useState(() => resolvePreference(localStorage.getItem(preferenceKey)));
  const mode = preference === "operations" ? (isDarkMode ? "dark" : "light") : preference;
  function choose(value: string) {
    const next = resolvePreference(value);
    setPreference(next);
    if (next === "operations") localStorage.removeItem(preferenceKey);
    else localStorage.setItem(preferenceKey, next);
  }
  return { preference, mode, choose };
}
