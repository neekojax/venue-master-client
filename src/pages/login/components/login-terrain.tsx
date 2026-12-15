import styles from "../login.module.css";

// 将左右两组网格投影到起伏的曲面，在模块加载时各生成一次。
function makeTerrain(east: boolean) {
  function point(x: number, y: number) {
    const peak = (cx: number, cy: number, spread: number) =>
      Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / spread);
    const height = east
      ? 98 * peak(114, 102, 6500) + 65 * peak(-12, 168, 5100) + 42 * peak(239, 131, 5900)
      : 73 * peak(45, 116, 7200) + 54 * peak(145, 88, 3600) + 68 * peak(172, 195, 8400);
    const projected = 10 + y + 0.47 * x - height + 6 * Math.sin(x * 0.022 + y * 0.032);
    return `${x.toFixed(1)} ${projected.toFixed(1)}`;
  }

  const lines: string[] = [];
  for (let i = 0; i < 31; i++) {
    const row = [],
      column = [];
    for (let k = 0; k <= 50; k++) {
      row.push(point(k * 8, 12 * i + 38));
      column.push(point(i * 14 + k * 1.66 - 30, 8 * k + 38));
    }
    lines.push("M" + row.join("L"), "M" + column.join("L"));
  }
  return { path: lines.join(""), marker: east ? point(121.5, 98) : point(63.7, 86) };
}

const terrain = [makeTerrain(false), makeTerrain(true)];

export default function LoginTerrain() {
  return (
    <div className={styles.terrain} aria-hidden="true">
      {terrain.map(({ path, marker }) => (
        <svg key={marker} viewBox="0 0 400 280" preserveAspectRatio="none">
          <path d={path} fill="none" stroke="var(--ridge)" strokeWidth="0.85" />
          <g transform={`translate(${marker})`} fill="currentColor">
            <circle r="10" opacity="0.09" />
            <circle r="4" stroke="var(--page-bg)" strokeWidth="1.5" />
          </g>
        </svg>
      ))}
    </div>
  );
}
