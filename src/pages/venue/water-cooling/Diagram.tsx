import { Fragment, type ReactNode } from "react";
const repeat = (n: number, fn: (i: number) => ReactNode) =>
  Array.from({ length: n }, (_, i) => <Fragment key={i}>{fn(i)}</Fragment>);
export function Diagram({ back, supply, offline }: { back: string; supply: string; offline: boolean }) {
  const defs = (
    <defs>
      <pattern id="ln-mesh" width="32" height="18" patternUnits="userSpaceOnUse">
        <path d="M0 0L32 18M32 0L0 18" stroke="var(--mesh)" strokeWidth=".55" opacity=".52" />
      </pattern>
      <radialGradient id="ln-fade">
        <stop stopColor="white" />
        <stop offset="1" stopColor="white" stopOpacity="0" />
      </radialGradient>
      <mask id="ln-shade">
        <ellipse cx="390" cy="154" rx="530" ry="128" fill="url(#ln-fade)" />
      </mask>
      <linearGradient id="ln-metal" x2="0" y2="1">
        <stop stopColor="#324759" />
        <stop offset=".2" stopColor="#91a5b6" />
        <stop offset=".39" stopColor="#516b83" />
        <stop offset=".78" stopColor="#24384c" />
        <stop offset="1" stopColor="#101e2c" />
      </linearGradient>
      <linearGradient id="ln-steel" x2=".9" y2=".7">
        <stop stopColor="#a5bacb" />
        <stop offset=".4" stopColor="#768ea3" />
        <stop offset="1" stopColor="#374c62" />
      </linearGradient>
      <linearGradient id="ln-side" x2="1" y2=".2">
        <stop stopColor="#3a5268" />
        <stop offset="1" stopColor="#1a2839" />
      </linearGradient>
      <linearGradient id="ln-front" x2=".3" y2="1">
        <stop stopColor="#516b82" />
        <stop offset="1" stopColor="#24394e" />
      </linearGradient>
      <pattern id="ln-grate" width="4" height="4" patternUnits="userSpaceOnUse">
        <rect width="4" height="4" fill="#142637" />
        <path d="M0 1H4" stroke="#688197" strokeWidth=".85" />
      </pattern>
      <filter id="ln-glow" x="-50%" y="-200%" width="200%" height="500%">
        <feGaussianBlur stdDeviation="4" />
      </filter>
      <g id="ln-fan">
        <ellipse rx="22" ry="20" fill="#192c3b" stroke="#bacbd7" strokeWidth="1.5" />
        <circle r="17.8" fill="#0b1622" />
        {repeat(8, (i) => (
          <path
            d="M0,0Q-13,-4 -7,-15Q-3,-18 1,-16Q-4,-9 0,0"
            fill="#476077"
            transform={`rotate(${i * 45})`}
          />
        ))}
        {repeat(4, (i) => (
          <circle r={6 + i * 3.7} fill="none" stroke="#8297a9" strokeWidth=".6" />
        ))}
        <circle r="4" fill="#92a6b7" />
      </g>
      <g id="ln-rack">
        <path d="M0 0L22 -12H66L44 0Z" fill="url(#ln-steel)" stroke="#99adbf" strokeWidth=".8" />
        <path d="M44 0L66 -12V116L44 128Z" fill="url(#ln-side)" stroke="#546c81" />
        <path d="M48 5L62 -3V109L48 117Z" fill="#213649" stroke="#536a7b" />
        <path d="M51 110V8L59 3V106Z" fill="#142435" />
        <rect width="44" height="128" fill="url(#ln-front)" stroke="#7290a7" />
        <rect x="3" y="4" width="38" height="119" fill="#0a1722" />
        {repeat(11, (i) => (
          <g transform={`translate(5 ${6 + i * 10.5})`}>
            <rect width="34" height="9" rx="1" fill="url(#ln-side)" />
            <rect x="2" y="1.5" width="21" height="6" fill="#0b1721" />
            <path d="M4 3H21M4 5H21" stroke="#30495b" strokeWidth="1" />
            <rect x="25" y="2" width="2.5" height="2" fill="#65fbd8" />
            <rect x="30" y="2" width="2" height="2" fill="#59b9fc" />
            <path d="M25 6H32" stroke="#0d1b28" />
          </g>
        ))}
        <path d="M3 1H40" stroke="#acbdca" />
        <path d="M1 128H43" stroke="#102233" strokeWidth="3" />
      </g>
    </defs>
  );
  function pipe(d: string, c: string) {
    return (
      <>
        <path d={d} stroke={c} strokeWidth="11" filter="url(#ln-glow)" opacity=".3" />
        <path d={d} stroke="var(--pipe-edge)" strokeWidth="13" />
        <path d={d} stroke={c} strokeWidth="9" opacity=".85" />
        <path d={d} stroke="var(--pipe-core)" strokeWidth="6" opacity=".6" />
        <path d={d} stroke={c} strokeWidth="4" strokeDasharray="14 30" className="flow" />
      </>
    );
  }

  return (
    <svg viewBox="0 0 780 274" role="img" aria-label="干冷器经循环泵供水至矿机机柜，回水返回干冷器">
      {defs}
      <rect width="780" height="274" fill="url(#ln-mesh)" mask="url(#ln-shade)" />
      <g strokeLinejoin="round" fill="none" strokeLinecap="round">
        {pipe(
          "M587 100 H532 Q522 100 522 90V74Q522 64 512 64H263Q253 64 253 74V92 Q253 102 243 102H188",
          "#ffa44c",
        )}
        {pipe(
          "M183 161H264Q274 161 274 171V175Q274 185 284 185H492Q502 185 502 175V171Q502 161 512 161H587",
          "#25e3d2",
        )}
      </g>
      {repeat(2, (i) => (
        <>
          <g transform={`translate(${i ? 470 : 296} 64)`}>
            <path d="M4 -5L-3 0L4 5" stroke="#fff1cf" fill="none" strokeWidth="2.5" />
          </g>
          <g transform={`translate(${i ? 475 : 298} 185)`}>
            <path d="M-4 -5L3 0L-4 5" stroke="#bafff8" fill="none" strokeWidth="2.5" />
          </g>
        </>
      ))}
      <g textAnchor="middle" fontSize="14" fontWeight="500">
        <text x="388" y="44" fill="var(--tt02)">
          回液温度{" "}
          <tspan className="val" fontSize="21" fontWeight="600" dx="5">
            {back}
          </tspan>
        </text>
        <text x="388" y="115" fill="var(--tt01)">
          供液温度{" "}
          <tspan className="val" fontSize="21" fontWeight="600" dx="5">
            {supply}
          </tspan>
        </text>
      </g>
      <g transform="translate(36 96)">
        <ellipse
          cx="82"
          cy="95"
          rx="103"
          ry="18"
          fill="var(--machine-shadow)"
          opacity=".8"
          filter="url(#ln-glow)"
        />
        <path d="M0 70V98H8V74 M137 70V98H145V70 M176 53V80H183V56" fill="url(#ln-steel)" />
        <path d="M0 0H145V82H0Z" fill="url(#ln-steel)" stroke="#8399aa" />
        <path d="M145 0L184 -32V52L145 82Z" fill="url(#ln-side)" stroke="#617689" />
        <path d="M150 6L179 -18V46L150 70Z" fill="url(#ln-grate)" />
        <path d="M0 0L39 -32H184L145 0Z" fill="#70899b" stroke="#adc2d2" />
        {repeat(6, (i) => (
          <use
            href="#ln-fan"
            transform={`translate(${34 + (i % 3) * 47 + (i > 2 ? 18 : 0)},${i > 2 ? -24 : -8}) matrix(1 0 -.4 .38 0 0)`}
          />
        ))}
        <path d="M1 3H144" stroke="#c5d5df" />
        {repeat(3, (i) => (
          <g transform={`translate(${5 + i * 47} 9)`}>
            <rect width="41" height="63" fill="url(#ln-grate)" stroke="#223446" strokeWidth="2" />
            <path d="M0 61L41 1 M0 1L41 61" stroke="#40556a" strokeWidth="1.4" />
          </g>
        ))}
        <path d="M0 79H145" stroke="#263c50" strokeWidth="3" />
        <rect x="113" y="75" width="18" height="2.5" fill="#31ebd1" />
      </g>
      <g transform="translate(323 131)">
        <ellipse
          cx="67"
          cy="69"
          rx="75"
          ry="9"
          fill="var(--machine-shadow)"
          opacity=".9"
          filter="url(#ln-glow)"
        />
        <path d="M0 65L10 56H135L125 65Z" fill="#70869a" />
        <rect y="65" width="125" height="6" fill="#344a60" />
        <path d="M17 64V46H32V64 M85 64V40H103V64" fill="#445c70" />
        <rect x="6" y="47" width="120" height="14" rx="2" fill="url(#ln-metal)" />
        <rect x="16" y="20" width="64" height="31" fill="url(#ln-metal)" />
        <ellipse cx="16" cy="35" rx="9" ry="15" fill="#263b4a" stroke="#6f849a" strokeWidth="3" />
        <path d="M15 24V46 M12 26V44 M18 26V44" stroke="#101e2b" strokeWidth="2" />
        {repeat(6, (i) => (
          <path d={`M26 ${23 + i * 5}h37`} stroke="#1f3448" strokeWidth="2" />
        ))}
        <rect x="33" y="12" width="24" height="10" rx="2" fill="url(#ln-steel)" />
        <rect x="36" y="15" width="13" height="3" fill="#22384d" />
        <rect x="65" y="17" width="9" height="38" rx="3" fill="url(#ln-metal)" />
        <path d="M82 32V15H101V32" fill="url(#ln-steel)" />
        <rect x="77" y="11" width="29" height="7" rx="2" fill="url(#ln-metal)" />
        <circle cx="94" cy="39" r="24" fill="url(#ln-steel)" stroke="#96adbb" />
        <circle cx="94" cy="39" r="19" fill="#21394c" stroke="#172836" strokeWidth="2" />
        <circle cx="94" cy="39" r="14" fill="url(#ln-metal)" stroke="#7496aa" strokeWidth="2" />
        <circle cx="94" cy="39" r="7" fill="#132333" stroke="#2ce0c8" strokeWidth="2" />
        {repeat(6, (i) => (
          <rect
            x={i < 3 ? i * 5 : 123 + (i - 3) * 5}
            y="44"
            width="3"
            height="20"
            rx="1"
            fill="url(#ln-steel)"
          />
        ))}
      </g>
      <g transform="translate(548 66)">
        <ellipse
          cx="86"
          cy="126"
          rx="98"
          ry="18"
          opacity=".85"
          fill="var(--machine-shadow)"
          filter="url(#ln-glow)"
        />
        {repeat(4, (i) => (
          <use href="#ln-rack" transform={`translate(${(3 - i) * 44} 0) scale(.88 1)`} />
        ))}
      </g>
      <g textAnchor="middle" fontSize="15" fontWeight="500" fill="var(--ink)">
        {[
          [126, "干冷器", offline ? "VFG2 通信离线" : "VFG1 / VFG2"],
          [388, "主循环泵", "P01 · VF01"],
          [636, "矿机机柜", "冷却负载"],
        ].map(([x, t, n]) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <text className="eqname" y="229">
              {t}
            </text>
            <text
              className="eqsub"
              y="251"
              fill={x === 126 && offline ? "var(--warning)" : "var(--muted)"}
              fontSize="13"
              fontWeight="400"
            >
              {n}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
