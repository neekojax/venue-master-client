import { useState } from "react";
import { Empty } from "antd";
import { causes } from "./impact";
import type { CauseShareData, EventType } from "./types";

import { t } from "@/locales";

const SimplePieChart = ({ data }: { data: CauseShareData[] }) => {
  const [active, setActive] = useState<EventType>();
  const items = data.filter((item) => item.share > 0 && causes[item.type]).sort((a, b) => b.share - a.share);
  if (!items.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("暂无数据")} />;

  const total = items.reduce((sum, item) => sum + item.share, 0);
  const selected = items.find((item) => item.type === active) ?? items[0];
  let offset = 0;

  return (
    <div className="impact-causes">
      <div className="impact-ring" aria-hidden="true">
        <svg viewBox="0 0 128 128" onMouseLeave={() => setActive(undefined)}>
          {items.map(({ type, share }) => {
            const length = (share * 100) / total;
            const gap = items.length === 1 ? 0 : Math.min(0.5, length * 0.15);
            const start = offset;
            offset += length;
            return (
              <circle
                key={type}
                cx="64"
                cy="64"
                r="53"
                fill="none"
                pathLength={100}
                transform="rotate(-90 64 64)"
                stroke={causes[type].color}
                strokeWidth={active === type ? 19 : 16}
                strokeDasharray={`${length - gap} ${100 - length + gap}`}
                strokeDashoffset={-start}
                opacity={active && active !== type ? 0.55 : 1}
                onMouseEnter={() => setActive(type)}
              />
            );
          })}
        </svg>
        <div>
          <strong>{selected.share.toFixed(1)}%</strong>
          <span>{causes[selected.type].label}</span>
        </div>
      </div>
      <ul className="impact-shares" onMouseLeave={() => setActive(undefined)}>
        {items.map(({ type, share }) => (
          <li
            key={type}
            onMouseEnter={() => setActive(type)}
            className={active === type ? "is-active" : undefined}
          >
            <i className="impact-dot" style={{ backgroundColor: causes[type].color }} />
            <span>{causes[type].label}</span>
            <strong>{share.toFixed(2)}%</strong>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default SimplePieChart;
