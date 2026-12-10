const colors = ["#526e8c", "#53776e", "#746888", "#836f59"];
const opacity = [0, 0.25, 0.65, 1];
const patternMask = 0x3fffffff;

export function buildSiteMarks(codes: string[]) {
  const marks = new Map<string, React.ReactElement>();
  const patterns = new Set<number>();
  for (const code of [...new Set(codes)].sort()) {
    let seed = 2166136261;
    for (let i = 0; i < code.length; i++) {
      seed = Math.imul(seed ^ code.charCodeAt(i), 16777619) >>> 0;
    }
    // Reserve a distinct, visible pattern even when two codes hash to the same tiles.
    while (!(seed & patternMask) || patterns.has(seed & patternMask)) {
      seed = (seed + 1) >>> 0;
    }
    patterns.add(seed & patternMask);
    marks.set(code, renderSiteMark(seed));
  }
  return marks;
}

function renderSiteMark(seed: number) {
  return (
    <svg
      className="anomaly-site-mark"
      viewBox="-1 -1 7 7"
      fill={colors[seed >>> 30]}
      aria-hidden="true"
      focusable="false"
    >
      {Array.from({ length: 25 }, (_, index) => {
        const x = index % 5;
        const y = Math.floor(index / 5);
        const tile = y * 3 + Math.min(x, 4 - x);
        const shade = (seed >>> (tile * 2)) & 3;
        return shade > 0 && <rect key={index} x={x} y={y} width="1" height="1" opacity={opacity[shade]} />;
      })}
    </svg>
  );
}
