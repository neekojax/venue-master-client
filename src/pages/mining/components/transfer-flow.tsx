import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftOutlined, ArrowRightOutlined } from "@ant-design/icons";
import { Tooltip } from "antd";
import type { TransferRule } from "../type";
import { accountLinkClass, customerColors, transferColors } from "./account-colors";
import { ROUTE_PATHS } from "@/constants/common";

import { t } from "@/locales";

export function TransferDirection({
  incoming,
  peer,
  venueId,
  peerId,
  ratio,
  compact = false,
  tooltip,
  disabledReason,
}: {
  incoming: boolean;
  peer: string;
  venueId: number;
  peerId?: number;
  ratio: number;
  compact?: boolean;
  tooltip: ReactNode;
  disabledReason?: string;
}) {
  const colors = incoming ? transferColors : customerColors;
  return (
    <Tooltip title={tooltip} trigger={["hover", "focus"]}>
      <div
        className={`items-center whitespace-nowrap text-xs ${
          compact ? "grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-1" : "flex gap-1.5"
        }`}
        style={{ color: colors.color }}
      >
        <span
          className={`inline-flex shrink-0 items-center rounded-md py-1 font-medium leading-none ${
            compact ? "gap-0.5 px-1" : "gap-1 px-1.5"
          }`}
          style={{ background: colors.background }}
        >
          {incoming && <ArrowLeftOutlined aria-hidden />}
          {incoming ? t("来自") : t("转至")}
          {!incoming && <ArrowRightOutlined aria-hidden />}
        </span>
        {!disabledReason && venueId > 0 && peerId ? (
          <Link to={ROUTE_PATHS.miningDetail(venueId, peerId)} className={accountLinkClass}>
            {peer}
          </Link>
        ) : (
          <span
            tabIndex={disabledReason ? 0 : undefined}
            aria-disabled={disabledReason ? true : undefined}
            className="min-w-0 truncate font-medium text-slate-700 aria-disabled:cursor-not-allowed"
          >
            {peer}
          </span>
        )}
        <span className="shrink-0 font-semibold tabular-nums">{ratio}%</span>
      </div>
    </Tooltip>
  );
}

export function TransferFlow({
  venueId,
  incoming,
  rules,
  disabledReason,
}: {
  venueId: number;
  incoming: boolean;
  rules?: TransferRule[];
  disabledReason?: string;
}) {
  if (!rules?.length) return null;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      {rules.map((rule) => (
        <TransferDirection
          key={rule.id}
          compact
          disabledReason={disabledReason}
          incoming={incoming}
          venueId={venueId}
          peer={incoming ? rule.source_name : rule.target_name}
          peerId={incoming ? rule.source_pool_id : rule.target_pool_id}
          ratio={rule.transfer_ratio}
          tooltip={
            <div>
              <div>
                {rule.source_name} → {rule.target_name} · {rule.transfer_ratio}%
              </div>
              <div className="text-xs">
                {rule.start_time} – {rule.end_time || t("长期有效")}
              </div>
              {disabledReason && <div>{disabledReason}</div>}
            </div>
          }
        />
      ))}
    </div>
  );
}
