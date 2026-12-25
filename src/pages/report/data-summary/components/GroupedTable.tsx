import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

import { t } from "@/locales";

export function MoreLink({ path, date, label }: { path: string; date: string; label: string }) {
  return (
    <Link className="r-more" aria-label={label} to={{ pathname: path, search: "?date=" + date }}>
      {t("查看更多")}
      <ChevronRight aria-hidden />
    </Link>
  );
}

type Column = { label: string; unit?: string; className?: string };
type Row = { name: string; values: string[] };
type Props = {
  title: string;
  columns: Column[];
  groups: { kind: string; rows: Row[] }[];
  periods?: string[];
};

export default function GroupedTable({ title, columns, groups, periods }: Props) {
  if (!groups.some((group) => group.rows.length)) return <div className="r-empty">{t("暂无数据")}</div>;
  const fields = periods
    ? periods.flatMap((period) =>
        columns.map((col, i) => ({
          ...col,
          key: period + col.label,
          className: i === 0 ? "r-split" : undefined,
        })),
      )
    : columns.map((col) => ({ ...col, key: col.label }));

  const headers = fields.map((col) => (
    <th key={col.key} scope="col" className={col.className}>
      {col.label}
      {col.unit && <small>{col.unit}</small>}
    </th>
  ));

  return (
    <div className="r-table-wrap">
      <table aria-label={title}>
        <thead>
          <tr>
            <th scope="colgroup" colSpan={2} rowSpan={periods ? 2 : 1}>
              {t("分组")}
            </th>
            {periods
              ? periods.map((period) => (
                  <th scope="colgroup" className="r-split r-group" key={period} colSpan={columns.length}>
                    {period}
                  </th>
                ))
              : headers}
          </tr>
          {periods && <tr>{headers}</tr>}
        </thead>
        {groups.map(
          ({ kind, rows }) =>
            rows.length > 0 && (
              <tbody key={kind}>
                {rows.map((row, i) => (
                  <tr key={row.name}>
                    {i === 0 && (
                      <th scope="rowgroup" className="r-kind" rowSpan={rows.length}>
                        {kind}
                      </th>
                    )}
                    <th scope="row" data-kind={kind}>
                      {row.name || "—"}
                    </th>
                    {fields.map((col, j) => (
                      <td
                        key={col.key}
                        className={col.className}
                        data-label={[col.label, col.unit].filter(Boolean).join(" ")}
                      >
                        {row.values[j]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ),
        )}
      </table>
    </div>
  );
}
