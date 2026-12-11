import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { CanvasRenderer, SVGRenderer } from "echarts/renderers";
import echarts from "./library";
import { cn } from "@/utils";

interface ReactEchartsProps {
  theme?: string;
  renderer?: "canvas" | "svg";
  option: any;
  className?: string;
  style?: React.CSSProperties;
}

interface RefProps {
  getEChartInstance: () => echarts.ECharts | null;
}

export const ReactEcharts = forwardRef<RefProps, ReactEchartsProps>(function (
  { theme = "light", option, renderer, className, style },
  ref,
) {
  const eleRef = useRef<HTMLDivElement | null>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);

  useImperativeHandle(ref, () => ({
    getEChartInstance: () => chartInstance.current,
  }));

  useEffect(() => {
    const element = eleRef.current;
    if (!element) return;

    echarts.use(renderer === "svg" ? SVGRenderer : CanvasRenderer);
    const chart = echarts.init(element, theme, { renderer });
    chartInstance.current = chart;

    const resizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (Math.round(width) !== chart.getWidth() || Math.round(height) !== chart.getHeight()) {
        chart.resize();
      }
    });

    resizeObserver.observe(element);
    return () => {
      resizeObserver.disconnect();
      chart.dispose();
      chartInstance.current = null;
    };
  }, [theme, renderer]);

  useEffect(() => {
    const chart = chartInstance.current;
    if (!chart) return;
    // resize consumes the pending option in one layout pass. Flush before callers read the canvas.
    chart.setOption(option, { notMerge: true, lazyUpdate: true });
    chart.resize();
    chart.getZr().flush();
  }, [option, theme, renderer]);

  return <div ref={eleRef} className={cn("w-full h-full", className)} style={style} />;
});

ReactEcharts.displayName = "ReactEcharts";
