import React, { useEffect, useRef, useState } from "react";
// import { Radio } from 'antd';
import { useParams } from "react-router-dom";
import { Spin } from "antd";
import { LineChart } from "echarts/charts";
import { GridComponent, TitleComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { formatAmount } from "@/utils/num";

import { t } from "@/locales";
import { fetchBtcPrice } from "@/pages/report/api.tsx";

// 注册 ECharts 组件
echarts.use([LineChart, GridComponent, TooltipComponent, TitleComponent, CanvasRenderer]);

// 定义返回值类型
interface HashRecord {
  date: string;
  openPrice: number;
}

interface ApiResponse {
  data: HashRecord[];
}

const ChartPriceCard: React.FC<{
  loading: any;
  priceDiffPercent?: number;
  chartDate: string;
  onLoaded?: () => void;
}> = ({ loading, priceDiffPercent, chartDate, onLoaded }) => {
  const domRef = useRef<HTMLDivElement | null>(null);
  const { venueId } = useParams<{ venueId: string }>();
  const chartRef = useRef<echarts.EChartsType | null>(null);
  const [dates, setDates] = useState<string[]>([]);
  const [hashValues, setHashValues] = useState<number[]>([]);
  // const [dailyData, setDailyData] = useState<string[]>([]);

  // 获取数据
  const fetchData = async () => {
    try {
      const response: ApiResponse = await fetchBtcPrice(chartDate);
      setDates(response.data.map((item) => item.date));
      setHashValues(response.data.map((item) => item.openPrice));
      onLoaded?.();

      // 处理响应数据
    } catch (error) {
      // 处理错误
      console.log(error);
    }
  };

  useEffect(() => {
    fetchData();
  }, [venueId]);
  // 获取当前日期

  useEffect(() => {
    if (!domRef.current) return;
    // console.log(dates, hashValues)

    const chart = echarts.init(domRef.current);
    chartRef.current = chart;
    const lineColor = priceDiffPercent !== undefined && priceDiffPercent < 0 ? "#ef4444" : "#22ab94";

    const option = {
      title: { text: "", show: false, left: "center", top: 0, textStyle: { fontSize: 12, fontWeight: 600 } },
      // grid: { left: 12, right: 12, top: 10, bottom: 16, containLabel: true },
      grid: { left: 0, right: 0, top: 0, bottom: 0, containLabel: true },
      tooltip: {
        show: false,
        trigger: "axis",
        axisPointer: { type: "line" },
        formatter: (params: any) => {
          // params 是数组，因为 trigger: "axis"
          return params
            .map((item: any) =>
              t("{{value}}<br>{{marker}}单价：{{value2}} USDT", {
                value: echarts.format.encodeHTML(item.name || ""),
                marker: item.marker,
                value2: item.value,
              }),
            )
            .join("<br/>");
        },
      },
      xAxis: {
        type: "category",
        show: false,
        boundaryGap: false,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: {
          show: true,
          formatter: (value: string) => {
            // 假设 value = "2025-08-23"
            const d = new Date(value);
            if (!isNaN(d.getTime())) {
              const month = d.getMonth() + 1;
              const day = d.getDate();
              return `${month}-${day}`;
            }
            // 如果不是标准日期字符串，比如 "2025/08/23"
            const parts = value.split(/[-/]/);
            if (parts.length >= 3) {
              return `${parts[1]}-${parts[2]}`;
            }
            return value;
          },
        },
        data: dates,
        // data: Array.from({ length: 256 }, (_, i) => i)
      },
      yAxis: {
        show: false,
        type: "value",
        min: hashValues.length > 0 ? Math.floor(Math.min(...hashValues)) : 0,
        // max: 100,
        splitNumber: 4,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          //  formatter: "{value}"
          formatter: (value: number) => {
            return formatAmount(value, 0);
          },
        },
        splitLine: { lineStyle: { type: "dashed" } },
      },
      series: [
        {
          type: "line",
          smooth: true,
          symbol: "none",
          data: hashValues,
          // data: makeWave(0),
          lineStyle: { width: 2, color: lineColor }, //rgb(81, 180, 76)
          // areaStyle: { opacity: 0.35 }
          // areaStyle: {
          //   color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          //     { offset: 0, color: "rgba(245, 158, 11, 0.2)" },
          //     { offset: 1, color: "rgba(245, 158, 11, 0)" },
          //   ]),
          // },
        },
      ],
    };

    chart.setOption(option);

    // 自适应：优先使用 ResizeObserver，其次监听窗口
    const observer = new ResizeObserver(() => {
      chartRef.current?.resize();
    });
    observer.observe(domRef.current);

    return () => {
      observer.disconnect();
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, [dates, hashValues, priceDiffPercent]);

  return (
    <Spin spinning={!!loading}>
      <div ref={domRef} style={{ width: "100%", height: 80 }} />
    </Spin>
  );
};

export default ChartPriceCard;
