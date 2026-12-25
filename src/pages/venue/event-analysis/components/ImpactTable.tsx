import { useEffect, useMemo, useState } from "react";
import { Select, Switch, Table, type TableColumnsType } from "antd";
import { Table2 } from "lucide-react";
import { causes, eventTypes, type ImpactRow } from "./impact";

import { getLanguage, t } from "@/locales";

const columns: TableColumnsType<ImpactRow> = [
  {
    title: t("场地名称"),
    dataIndex: "label",
    fixed: "left",
    ellipsis: true,
    width: "24%",
    sorter: (a, b) => a.label.localeCompare(b.label),
  },
  ...eventTypes.map((type): TableColumnsType<ImpactRow>[number] => ({
    key: type,
    title: (
      <span className="impact-category">
        <i className="impact-dot" style={{ backgroundColor: causes[type].color }} />
        {causes[type].label}
      </span>
    ),
    align: "right",
    sorter: (a, b) => a.rates[type] - b.rates[type],
    render: (_, row) => {
      const value = row.rates[type];
      return (
        <span
          className={value > 1 ? "impact-rate is-high" : value > 0 ? "impact-rate" : "impact-rate is-zero"}
        >
          {value.toFixed(2)}%
        </span>
      );
    },
  })),
];

export default function ImpactTable({ rows }: { rows: ImpactRow[] }) {
  const [sites, setSites] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [current, setCurrent] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  useEffect(() => setCurrent(1), [rows]);
  const options = useMemo(
    () =>
      rows
        .map((row) => row.label)
        .filter(Boolean)
        .sort()
        .map((value) => ({ label: value, value })),
    [rows],
  );
  const visible = rows.filter(
    (row) => (showAll || row.total > 0) && (!sites.length || sites.includes(row.label)),
  );
  return (
    <section className="impact-panel impact-detail">
      <div className="impact-heading">
        <h3>
          <Table2 size={16} />
          {t("场地影响明细")}
        </h3>
        <span className="impact-threshold">{t("影响率超过 1%")}</span>
        <div className="impact-table-controls">
          <label>
            <Switch
              size="small"
              checked={showAll}
              aria-label={t("显示所有场地")}
              onChange={(checked) => {
                setShowAll(checked);
                setCurrent(1);
              }}
            />
            {t("显示所有场地")}
          </label>
          <Select
            className="impact-sites"
            mode="multiple"
            allowClear
            maxTagCount="responsive"
            aria-label={t("筛选场地（多选）")}
            placeholder={t("筛选场地（多选）")}
            options={options}
            value={sites}
            onChange={(values) => {
              setSites(values);
              setCurrent(1);
            }}
          />
        </div>
      </div>
      <Table<ImpactRow>
        size="small"
        className="impact-table"
        rowKey="label"
        tableLayout="fixed"
        columns={columns}
        dataSource={visible}
        sortDirections={["descend", "ascend", "descend"]}
        scroll={{ x: getLanguage() === "en" ? 1250 : 1090 }}
        pagination={{
          current,
          pageSize,
          showSizeChanger: true,
          pageSizeOptions: [5, 10, 20, 50, 100, 200],
          showTotal: (total) => t("共 {{total}} 条", { total }),
          onChange: (page, size) => {
            setCurrent(size === pageSize ? page : 1);
            setPageSize(size);
          },
        }}
      />
    </section>
  );
}
