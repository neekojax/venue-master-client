import { useParams } from "react-router-dom";
import { Col, Row, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import ShareCell, { ShareError } from "@/components/reconciliation/ShareCell";
import { getDateRange, useReconciliation, type Week } from "@/components/reconciliation/useReconciliation";
import type { WeeklyReportRow } from "./weeklyMock";
import { formatSettlementAmount } from "@/utils/format";

import { t } from "@/locales";

function weeklyColumns(weeks?: Map<string, Week>): ColumnsType<WeeklyReportRow> {
  return [
    {
      title: t("周次"),
      dataIndex: "weekLabel",
      key: "weekLabel",
      fixed: "left",
      width: 160,
      render: (_value, record) => (
        <div>
          <div className="font-medium text-slate-800">{t("第{{weekNo}}周", { weekNo: record.weekNo })}</div>
          <div className="text-xs text-slate-400">
            {record.startDate} ~ {record.endDate}
          </div>
        </div>
      ),
    },
    {
      title: t("理论算力(PH/s)"),
      dataIndex: "theoreticalHashrate",
      key: "theoreticalHashrate",
      width: 140,
      render: (value) => <span className="font-medium text-slate-700">{value.toFixed(2)}</span>,
    },
    {
      title: t("实际算力(PH/s)"),
      dataIndex: "actualHashrate",
      key: "actualHashrate",
      width: weeks ? 198 : 140,
      render: (value, row) => (
        <ShareCell key={row.startDate} data={weeks?.get(row.startDate)} metric="hashrate_ths">
          <span className="font-semibold text-blue-600">
            {formatSettlementAmount(value.toFixed(weeks ? 5 : 2))}
          </span>
        </ShareCell>
      ),
    },
    {
      title: t("算力有效率"),
      dataIndex: "hashEffectiveRate",
      key: "hashEffectiveRate",
      width: 130,
      render: (value) => (
        <Tag color={value >= 95 ? "green" : value >= 90 ? "gold" : "red"}>{value.toFixed(2)}%</Tag>
      ),
    },
    {
      title: t("产出(BTC)"),
      dataIndex: "incomeBtc",
      key: "incomeBtc",
      width: weeks ? 198 : 120,
      render: (v, row) => (
        <ShareCell key={row.startDate} data={weeks?.get(row.startDate)} metric="profit_btc">
          {formatSettlementAmount(v.toFixed(weeks ? 8 : 4))}
        </ShareCell>
      ),
    },
    {
      title: t("产出效率"),
      dataIndex: "incomeEfficiency",
      key: "incomeEfficiency",
      width: 120,
      render: (v) => v.toFixed(4),
    },
    {
      title: t("净有效率"),
      dataIndex: "netEffectiveRate",
      key: "netEffectiveRate",
      width: 120,
      render: (v) => (
        <span
          className={`font-semibold ${v >= 90 ? "text-emerald-600" : v >= 85 ? "text-amber-600" : "text-rose-600"}`}
        >
          {v.toFixed(2)}%
        </span>
      ),
    },
    {
      title: t("在架有效率"),
      dataIndex: "onlineRatio",
      key: "onlineRatio",
      width: 130,
      render: (v?: number) => (v == null ? "—" : v.toFixed(2) + "%"),
    },
    {
      title: t("故障数"),
      dataIndex: "faultCount",
      key: "faultCount",
      width: 100,
      render: (v) => <span className="font-medium text-amber-600">{v}</span>,
    },
    {
      title: t("故障率"),
      dataIndex: "faultRate",
      key: "faultRate",
      width: 100,
      render: (v) => (
        <span
          className={`font-medium ${v >= 0.8 ? "text-rose-600" : v >= 0.5 ? "text-amber-600" : "text-emerald-600"}`}
        >
          {v.toFixed(2)}%
        </span>
      ),
    },
    { title: t("待修数"), dataIndex: "pendingCount", key: "pendingCount", width: 100 },
    {
      title: t("待修率"),
      dataIndex: "pendingRate",
      key: "pendingRate",
      width: 100,
      render: (v) => `${v.toFixed(2)}%`,
    },
    { title: t("报废数"), dataIndex: "scrapCount", key: "scrapCount", width: 100 },
    {
      title: t("高温影响率"),
      dataIndex: "highTemperatureImpactRate",
      key: "highTemperatureImpactRate",
      width: 120,
      render: (v) => (
        <span
          className={`font-medium ${v >= 3 ? "text-rose-600" : v >= 2 ? "text-amber-600" : "text-emerald-600"}`}
        >
          {v.toFixed(2)}%
        </span>
      ),
    },
    {
      title: t("限电影响率"),
      dataIndex: "limitImpactRate",
      key: "limitImpactRate",
      width: 120,
      render: (v) => (
        <span
          className={`font-medium ${v >= 2 ? "text-violet-600" : v >= 1 ? "text-amber-600" : "text-emerald-600"}`}
        >
          {v.toFixed(2)}%
        </span>
      ),
    },
    { title: t("本周上架"), dataIndex: "weeklyOnlineCount", key: "weeklyOnlineCount", width: 100 },
    { title: t("本周下架"), dataIndex: "weeklyOfflineCount", key: "weeklyOfflineCount", width: 100 },
  ];
}

export default function WeeklyBusinessReport({ data }: { data: WeeklyReportRow[] }) {
  const { venueId } = useParams<{ venueId: string }>();
  const range = getDateRange(data.flatMap((r) => [r.startDate, r.endDate]));
  const { sites, failed, retry } = useReconciliation({ ...range, venueId, weekly: true });
  const columns = weeklyColumns(sites?.get(venueId ?? "")?.weeks);
  const summary = data.reduce(
    (acc, row) => {
      acc.hashEffectiveRate += row.hashEffectiveRate;
      acc.faultRate += row.faultRate;
      acc.highTemperatureImpactRate += row.highTemperatureImpactRate;
      acc.limitImpactRate += row.limitImpactRate;
      return acc;
    },
    {
      hashEffectiveRate: 0,
      faultRate: 0,
      highTemperatureImpactRate: 0,
      limitImpactRate: 0,
    },
  );
  const divisor = Math.max(data.length, 1);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-800">{t("运营周报")}</h3>
          <p className="text-sm text-slate-500">{t("最近 10 周核心经营指标趋势与结果汇总")}</p>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-600">
          {t("近10周")}
        </span>
      </div>
      <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70">
        <Row gutter={[12, 12]}>
          <Col xs={24} sm={12} xl={6}>
            <div className="rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white px-4 py-3">
              <div className="text-xs text-slate-500">{t("平均算力有效率")}</div>
              <div className="mt-1 text-2xl font-semibold text-blue-600">
                {(summary.hashEffectiveRate / divisor).toFixed(2)}%
              </div>
            </div>
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <div className="rounded-xl border border-amber-100 bg-gradient-to-br from-amber-50 to-white px-4 py-3">
              <div className="text-xs text-slate-500">{t("平均故障率")}</div>
              <div className="mt-1 text-2xl font-semibold text-amber-600">
                {(summary.faultRate / divisor).toFixed(2)}%
              </div>
            </div>
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <div className="rounded-xl border border-orange-100 bg-gradient-to-br from-orange-50 to-white px-4 py-3">
              <div className="text-xs text-slate-500">{t("平均高温影响率")}</div>
              <div className="mt-1 text-2xl font-semibold text-orange-600">
                {(summary.highTemperatureImpactRate / divisor).toFixed(2)}%
              </div>
            </div>
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <div className="rounded-xl border border-violet-100 bg-gradient-to-br from-violet-50 to-white px-4 py-3">
              <div className="text-xs text-slate-500">{t("平均限电影响率")}</div>
              <div className="mt-1 text-2xl font-semibold text-violet-600">
                {(summary.limitImpactRate / divisor).toFixed(2)}%
              </div>
            </div>
          </Col>
        </Row>
      </div>
      {failed && <ShareError retry={retry} />}
      <Table
        columns={columns}
        dataSource={data}
        pagination={false}
        scroll={{ x: 1900 }}
        rowKey="key"
        size="middle"
        rowClassName={(_, index) => (index % 2 === 0 ? "bg-white" : "bg-slate-50/50")}
        className="weekly-report-table"
      />
    </div>
  );
}
