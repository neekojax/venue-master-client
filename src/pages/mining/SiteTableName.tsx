import type { ReactNode } from "react";

const badgeColors = [
  "bg-blue-100 text-blue-800",
  "bg-teal-100 text-teal-800",
  "bg-violet-100 text-violet-800",
  "bg-amber-100 text-amber-800",
  "bg-slate-200 text-slate-700",
];

export function SiteTableName({ name, children }: { name?: string; children: ReactNode }) {
  const label = name?.trim().toUpperCase();
  if (!label) return <>{children}</>;

  let hash = 0;
  for (const char of label) hash = (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0;

  return (
    <span className="flex min-w-0 items-center gap-2 font-medium text-slate-800">
      <span
        aria-hidden="true"
        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${badgeColors[hash % badgeColors.length]}`}
      >
        {Array.from(label).slice(0, 2).join("")}
      </span>
      {children}
    </span>
  );
}
