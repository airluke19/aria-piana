"use client";
import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsCoreOption } from "echarts/core";
import type { PALETTE } from "./theme";

echarts.use([BarChart, LineChart, GridComponent, MarkLineComponent, TooltipComponent, CanvasRenderer]);

/** L'istanza vive in un ref: cambiano le opzioni, il grafico non viene rimontato. */
export function Chart({
  option, label, onScrub, className = "h-72",
}: {
  option: EChartsCoreOption;
  label: string;
  onScrub?: (index: number | null) => void;
  className?: string;
}) {
  const node = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const scrub = useRef(onScrub);

  useEffect(() => {
    scrub.current = onScrub;
  }, [onScrub]);

  useEffect(() => {
    const instance = echarts.init(node.current);
    chart.current = instance;
    instance.on("updateAxisPointer", (event) => {
      const value = (event as { axesInfo?: { value: number }[] }).axesInfo?.[0]?.value;
      if (value != null) scrub.current?.(value);
    });
    instance.getZr().on("globalout", () => scrub.current?.(null));
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(node.current!);
    return () => {
      observer.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    chart.current?.setOption(option, { replaceMerge: ["series"] });
  }, [option]);

  return <div ref={node} role="img" aria-label={label} className={`w-full touch-pan-y ${className}`} />;
}

export function baseOption(labels: string[], palette: (typeof PALETTE)["light"]): EChartsCoreOption {
  const axisStyle = { color: palette.muted, fontSize: 11 };
  return {
    animation: false,
    textStyle: { fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif" },
    grid: { left: 34, right: 8, top: 18, bottom: 24 },
    tooltip: { trigger: "axis", showContent: false, axisPointer: { type: "shadow" } },
    xAxis: {
      type: "category",
      data: labels,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: palette.axis } },
      axisLabel: axisStyle,
    },
    yAxis: {
      type: "value",
      min: 0,
      axisLabel: axisStyle,
      splitLine: { lineStyle: { color: palette.grid } },
    },
  };
}
