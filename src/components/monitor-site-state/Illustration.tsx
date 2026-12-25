import { useId } from "react";

export type MonitorKind = "miners" | "faults" | "anomalies";

export default function Illustration({ kind }: { kind: MonitorKind }) {
  const id = useId();
  const surface = `url(#${id}-surface)`;
  const blue = `url(#${id}-blue)`;
  return (
    <svg width="160" height="132" viewBox="0 0 160 132" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={id + "-surface"} x2="0.35" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#dcecff" />
        </linearGradient>
        <linearGradient id={id + "-blue"} x2="0.8" y2="1">
          <stop stopColor="#87beff" />
          <stop offset="1" stopColor="#3c82ed" />
        </linearGradient>
      </defs>
      <circle cx="80" cy="65" r="59" fill="#f3f8ff" />
      <path d="M15 82h8m-4-4v8M125 17h10m-5-5v10" stroke="#9bc7fb" strokeWidth="2" strokeLinecap="round" />
      <circle cx="30" cy="25" r="3" fill="#c5defb" />
      <circle cx="147" cy="56" r="2.5" fill="#c5defb" />
      <ellipse cx="81" cy="110" rx="54" ry="7" fill="#deebfc" />
      {kind === "miners" ? (
        <g strokeLinejoin="round">
          {[48, 24, 0].map((y) => (
            <g key={y} transform={`translate(0 ${y})`}>
              <path d="M35 35l20-12h67l-20 12z" fill={surface} stroke="#abcdf5" />
              <path d="M102 35l20-12v20l-20 12z" fill="#8cb8f2" stroke="#8cb8f2" />
              <rect x="35" y="35" width="68" height="20" rx="4" fill={surface} stroke="#a5c9f5" />
              <rect x="42" y="41" width="32" height="8" rx="3" fill="#bcd9ff" />
              <path d="M48 44v2m6-2v2m6-2v2m6-2v2" stroke="#639eed" strokeWidth="2" strokeLinecap="round" />
              <circle cx="87" cy="45" r="2.5" fill="#4489ed" />
              <circle cx="95" cy="45" r="2.5" fill="#90bcfb" />
            </g>
          ))}
        </g>
      ) : (
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M70 86h20l4 18H66z" fill="#abcdf8" />
          <rect x="56" y="103" width="48" height="5" rx="2.5" fill="#8ebdf6" />
          <rect x="27" y="27" width="106" height="66" rx="9" fill={blue} />
          <rect x="27" y="24" width="106" height="66" rx="9" fill={surface} stroke="#9ac3f4" />
          <rect x="34" y="31" width="92" height="49" rx="5" fill="white" />
          <path d="M76 85h8" stroke="#8ab8ee" strokeWidth="2.5" />
          {kind === "faults" ? (
            <>
              <path d="M35 46h90M35 58h90M35 70h90M51 31v49m19-49v49m19-49v49m19-49v49" stroke="#edf5ff" />
              <path d="M41 59h15l6-9 8 20 10-30 9 19h10l5-7 5 7h9" stroke={blue} strokeWidth="3.5" />
            </>
          ) : (
            <>
              {[12, 22, 17, 29, 35].map((h, i) => (
                <rect key={i} x={44 + i * 15} y={75 - h} width="9" height={h} rx="2" fill="#c2dfff" />
              ))}
              <path d="M46 57l17-11 15 6 19-14 15 7" stroke={blue} strokeWidth="3" />
              <circle cx="78" cy="52" r="4" fill="#fff" stroke="#5597f1" strokeWidth="2.5" />
            </>
          )}
        </g>
      )}
      <g strokeLinecap="round">
        <path d="M119 96l15 15" stroke="#3578da" strokeWidth="8" />
        <circle cx="109" cy="86" r="18" fill="#f9fcff" fillOpacity=".87" stroke={blue} strokeWidth="5" />
        <path d="M98 86a11 11 0 0 1 11-11" stroke="#b1d2fc" strokeWidth="3" />
      </g>
    </svg>
  );
}
