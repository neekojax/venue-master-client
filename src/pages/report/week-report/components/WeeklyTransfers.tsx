import { Collapse, Table, Tag } from "antd";
import type { DataItem } from "./types";

import { t } from "@/locales";

export function WeeklyTransfers({ sites }: { sites: DataItem[] }) {
  const rows = sites.flatMap((site) =>
    (site.transfers ?? []).map((row) => ({
      ...row,
      venue: site.venue_name,
      id: site.venue_id + "-" + row.account_name + "-" + row.incoming,
      receiving: row.incoming || row.owner_type === 3,
    })),
  );
  if (!rows.length) return null;
  return (
    <Collapse
      className="mb-4"
      items={[
        {
          key: "transfers",
          label: t("转入账户及来源明细"),
          children: (
            <>
              <p className="mb-3 text-xs text-gray-500">
                {t("按关系生效日计算日均值。转入账户借用的理论算力不重复计入场地。")}
              </p>
              <Table
                size="small"
                rowKey="id"
                dataSource={rows}
                pagination={false}
                scroll={{ x: 1400 }}
                columns={[
                  { title: t("场地"), dataIndex: "venue" },
                  {
                    title: t("子账户"),
                    render: (_, r) => (
                      <>
                        <Tag color={r.receiving ? "cyan" : "purple"}>
                          {r.receiving ? t("转入") : [t("自营"), t("客户"), t("合资")][r.owner_type]}
                        </Tag>
                        {r.account_name}
                      </>
                    ),
                  },
                  { title: t("关联子账户"), render: (_, r) => r.related_accounts?.join("、") || "—" },
                  { title: t("比例变化"), render: (_, r) => r.ratios.map((v) => v + "%").join(" → ") },
                  {
                    title: t("天数"),
                    render: (_, r) =>
                      r.missingDays ? (
                        <Tag color="orange">{t("缺 {{count}} 天", { count: r.missingDays })}</Tag>
                      ) : (
                        r.days
                      ),
                  },
                  {
                    title: t("日均理论台数"),
                    align: "right",
                    render: (_, r) => r.averageMachines?.toLocaleString() ?? "—",
                  },
                  {
                    title: t("日均理论算力") + " (P)",
                    align: "right",
                    render: (_, r) => (r.averageTheory * 1000).toFixed(3),
                  },
                  {
                    title: t("日均结算算力") + " (P)",
                    align: "right",
                    render: (_, r) => (r.missingDays ? "—" : (r.averageActual * 1000).toFixed(3)),
                  },
                  {
                    title: t("有效率"),
                    align: "right",
                    render: (_, r) => (r.missingDays ? "—" : r.efficiency.toFixed(2) + "%"),
                  },
                  {
                    title: t("日均算力影响") + " (P)",
                    align: "right",
                    render: (_, r) => (r.missingDays ? "—" : (r.averageImpact * 1000).toFixed(3)),
                  },
                  {
                    title: t("产出") + " (BTC)",
                    align: "right",
                    render: (_, r) => (r.missingDays ? "—" : r.btc.toFixed(8)),
                  },
                  {
                    title: t("产出影响") + " (BTC)",
                    align: "right",
                    render: (_, r) => (r.missingDays ? "—" : r.outputImpact.toFixed(8)),
                  },
                ]}
              />
            </>
          ),
        },
      ]}
    />
  );
}
