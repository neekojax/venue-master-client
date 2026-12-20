import { Spin } from "antd";
import { useCoolingTheme } from "./theme";

export function CoolingLoading() {
  const { mode } = useCoolingTheme();
  return (
    <div
      className={
        "min-h-screen grid place-items-center " + (mode === "dark" ? "bg-[#090e15]" : "bg-[#f4f7fb]")
      }
    >
      <Spin />
    </div>
  );
}
