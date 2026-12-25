import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { type TableColumnsType, type TableColumnType, Tooltip } from "antd";
import { Info } from "lucide-react";
import { discountType, type FeeMode, type FeeRecord, numberValue, priceRanges } from "../fees";
import { ROUTE_PATHS } from "@/constants/common";
import { formatAmount, formatHashrate } from "@/utils/num";

import { getLanguage, t } from "@/locales";

type Key = keyof FeeRecord;
type Field = {
  key: Key;
  label: string;
  width: number;
  tip?: string;
  align?: "left" | "center" | "right";
  sort?: boolean;
  render: (row: FeeRecord) => ReactNode;
};

function missing() {
  return <span className="fee-muted">—</span>;
}

function metric(value: number, format: (n: number) => ReactNode, hideZero = false) {
  const n = numberValue(value);
  if (n === null || (hideZero && !n)) return missing();
  return n === 0 ? <span className="fee-muted">{format(n)}</span> : format(n);
}

function ratio(value: number, base = false) {
  return metric(
    value,
    (n) => {
      if (!n) return "0.00%";
      const level = n >= 100 ? "loss" : n >= 90 ? "warning" : n < 80 ? "good" : "normal";
      return <span className={`fee-${level} ${base ? "fee-badge" : ""}`}>{n.toFixed(2)}%</span>;
    },
    !base,
  );
}

function discount(value: string) {
  if (!value) return missing();
  const type = discountType(value);
  const level = type === "打折" ? "good" : type === "分润" ? "share" : "normal";
  const label = type === "打折" && value !== "打折" ? t(value) : t(type);
  return (
    <span className={`fee-badge fee-${level}`} title={label}>
      {label}
    </span>
  );
}

const decimal = (n: number) => n.toFixed(2);
const price = (n: number) => "$" + n.toFixed(4);
const money = (n: number) => formatAmount(n, 2, "$", false);

const venue: Field = {
  key: "venue_name",
  label: t("场地名称"),
  width: 220,
  align: "left",
  sort: true,
  render: (row) => {
    const name = row.venue_name;
    const special = name === "Arct-HF01-J XP-AR-US" || name === "ARCT Technologies-HF02-AR-US";
    return (
      <Tooltip title={name} mouseEnterDelay={0.35}>
        <Link
          className={special ? "fee-venue is-special" : "fee-venue"}
          to={ROUTE_PATHS.statisticsDetail(row.venue_id)}
          onClick={(e) => e.stopPropagation()}
        >
          {special && <span className="fee-badge fee-loss">{t("补充")}</span>}
          {name}
        </Link>
      </Tooltip>
    );
  },
};

const date: Field = {
  key: "date",
  label: t("收益日期"),
  width: 115,
  sort: true,
  align: "center",
  render: (r) => r.date?.slice(0, 10) || missing(),
};
const hash: Field = {
  key: "hash",
  label: t("24h算力"),
  width: 125,
  sort: true,
  render: (r) => metric(r.hash, (n) => formatHashrate(n, "TH", 2, "EH")),
};
const income: Field = {
  key: "income_btc",
  label: t("收益(BTC/USD/净USD)"),
  width: 235,
  sort: true,
  render: (r) => (
    <>
      {metric(r.income_btc, (n) => n.toFixed(4) + " BTC")}
      <div className="fee-income">
        {metric(r.total_income_usd, money)} / {metric(r.net_income, money)}
      </div>
    </>
  ),
};

const power: Field[] = [
  {
    key: "power_consumption",
    label: t("预估功耗"),
    width: 108,
    sort: true,
    tip: t("收到的最新一期电费账单总功耗，等于“账单分摊电量/对应期间矿池算力”"),
    render: (r) => metric(r.power_consumption, decimal),
  },
  {
    key: "nominal_power_consumption",
    label: t("额定功耗"),
    width: 94,
    sort: true,
    render: (r) => metric(r.nominal_power_consumption, decimal),
  },
  {
    key: "power_consumption_diff",
    label: t("功耗差异"),
    width: 100,
    sort: true,
    render: (r) =>
      metric(r.power_consumption_diff, (n) => (
        <span className={n > 10 ? "fee-loss" : n ? "fee-good" : ""}>{n.toFixed(2)}%</span>
      )),
  },
];
const hosting: Field[] = [
  {
    key: "total_hosting_fee",
    label: t("总托管费"),
    width: 135,
    sort: true,
    render: (r) => metric(r.total_hosting_fee, money),
  },
  {
    key: "hosting_fee_ratio",
    label: t("托管费占比"),
    width: 115,
    sort: true,
    render: (r) => ratio(r.hosting_fee_ratio, true),
  },
  {
    key: "managed_unit_price",
    label: t("托管单价"),
    width: 104,
    sort: true,
    render: (r) => metric(r.managed_unit_price, price),
  },
];
const discounts: Field[] = [
  {
    key: "discount_status",
    label: t("折扣状态"),
    width: 118,
    align: "center",
    tip: t("假定寄售期均可执行分润1%策略"),
    render: (r) => discount(r.discount_status),
  },
  {
    key: "discount_price",
    label: t("预估执行单价"),
    width: 116,
    tip: t("寄售期统一依据我方留存收入1%作为利润、收入99%用于支付托管运维费倒推托管单价"),
    render: (r) =>
      discountType(r.discount_status) === "不变" ? missing() : metric(r.discount_price, price, true),
  },
  {
    key: "discount_hosting_fee_ratio",
    label: t("折后托管费占比"),
    width: 128,
    tip: t("等于“打折或分润后托管费/（该期产币数*平均币价）”"),
    render: (r) => ratio(r.discount_hosting_fee_ratio),
  },
  {
    key: "discount_cost_ratio",
    label: t("折后成本比"),
    width: 110,
    tip: t("等于“（打折或分润后托管费+运维费）/（该期产币数*平均币价）”"),
    render: (r) => ratio(r.discount_cost_ratio),
  },
];
const downclock: Field[] = [
  {
    key: "downclock_discount",
    label: t("降频后折扣"),
    width: 122,
    align: "center",
    render: (r) => discount(r.downclock_discount),
  },
  {
    key: "downclock_discount_hosting_fee_ratio",
    label: t("降频后托管费占比"),
    width: 138,
    render: (r) => ratio(r.downclock_discount_hosting_fee_ratio),
  },
  {
    key: "downclock_discount_cost_ratio",
    label: t("降频后成本比"),
    width: 114,
    render: (r) => ratio(r.downclock_discount_cost_ratio),
  },
  {
    key: "shutdown_price",
    label: t("关机币价"),
    width: 125,
    render: (r) => metric(r.shutdown_price, money, true),
  },
  {
    key: "downclock_price_ranges",
    label: t("降频价格区间"),
    width: 165,
    render: (r) => <span className="fee-ranges">{priceRanges(r.downclock_price_ranges) || missing()}</span>,
  },
  {
    key: "downclock_before_profit",
    label: t("降频前利润"),
    width: 130,
    render: (r) => metric(r.downclock_before_profit, money, true),
  },
  {
    key: "downclock_after_profit",
    label: t("降频后利润"),
    width: 130,
    render: (r) => metric(r.downclock_after_profit, money, true),
  },
];
const period: Field = {
  key: "period_type",
  label: t("周期类型"),
  width: 108,
  align: "center",
  render: (r) => (r.period_type ? t(r.period_type) : missing()),
};

const groups = [
  { name: "power", title: t("功耗信息"), fields: power },
  { name: "hosting", title: t("托管费用"), fields: hosting },
  { name: "discount", title: t("折扣测算"), fields: discounts },
  { name: "downclock", title: t("降频测算"), fields: downclock },
];
export const fields = [venue, date, hash, income, ...groups.flatMap((g) => g.fields), period];
export const defaultKeys = fields.filter((f) => f !== hash && f !== income).map((f) => f.key);

export function buildColumns(
  {
    mode,
    visible,
    venueWidth,
    compact,
    showDates,
  }: {
    mode: FeeMode;
    visible: Key[];
    venueWidth: number;
    compact: boolean;
    showDates: boolean;
  },
  resize: (width: number) => void,
) {
  const columns: TableColumnsType<FeeRecord> = [];
  const withDate = showDates && visible.includes("date");
  let totalWidth = 0;
  function column(field: Field, first = false): TableColumnType<FeeRecord> {
    const { key, label, tip, sort, align = "right" } = field;
    const isVenue = field === venue;
    let width = field.width;
    if (isVenue) width = venueWidth;
    else if (getLanguage() === "en") width = Math.max(field.width, label.length * 7 + 54);
    else if (compact && key === "total_hosting_fee") width = 114;
    else if (compact && key === "hosting_fee_ratio") width = 102;
    totalWidth += width;
    return {
      key,
      dataIndex: key,
      align,
      width,
      fixed: isVenue ? "left" : undefined,
      className: first ? "fee-group-start" : undefined,
      onHeaderCell: isVenue
        ? () => ({ width, onColumnResize: resize, className: "fee-venue-header" })
        : undefined,
      title: tip ? (
        <span className="fee-label">
          {label}
          <Tooltip title={tip}>
            <Info size={13} tabIndex={0} aria-label={tip} onClick={(e) => e.stopPropagation()} />
          </Tooltip>
        </span>
      ) : (
        label
      ),
      sorter: sort
        ? (a, b) => {
            if (key === "venue_name" || key === "date") return a[key].localeCompare(b[key]);
            return Number(a[key] ?? 0) - Number(b[key] ?? 0);
          }
        : undefined,
      render: (_, row) =>
        isVenue && compact && withDate ? (
          <>
            {venue.render(row)}
            <small className="fee-muted">{date.render(row)}</small>
          </>
        ) : (
          field.render(row)
        ),
    };
  }
  const selected = (field: Field) =>
    visible.includes(field.key) &&
    (field !== date || (withDate && !compact)) &&
    (mode === "day" || field !== hash);
  for (const field of [venue, date, hash, income]) if (selected(field)) columns.push(column(field));
  // 窄屏优先并排显示场地、总费用和费率。
  const orderedGroups = compact ? [groups[1], groups[0], ...groups.slice(2)] : groups;
  for (const group of orderedGroups) {
    const children = group.fields.filter(selected).map((field, index) => column(field, index === 0));
    if (children.length)
      columns.push({
        key: group.name,
        title: <span className={`fee-group fee-group-${group.name}`}>{group.title}</span>,
        align: "center",
        className: "fee-group-start",
        children,
      });
  }
  if (selected(period)) columns.push(column(period, true));
  return { columns, totalWidth };
}
