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
  tooltip,
}: {
  incoming: boolean;
  peer: string;
  venueId: number;
  peerId?: number;
  ratio: number;
  tooltip: ReactNode;
}) {
  const colors = incoming ? transferColors : customerColors;
  return (
    <Tooltip title={tooltip}>
      <div className="flex items-center gap-1.5 whitespace-nowrap text-xs" style={{ color: colors.color }}>
        <span
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 font-medium leading-none"
          style={{ background: colors.background }}
        >
          {incoming && <ArrowLeftOutlined aria-hidden />}
          {incoming ? t("来自") : t("转至")}
          {!incoming && <ArrowRightOutlined aria-hidden />}
        </span>
        {venueId > 0 && peerId ? (
          <Link to={ROUTE_PATHS.miningDetail(venueId, peerId)} className={accountLinkClass}>
            {peer}
          </Link>
        ) : (
          <span className="min-w-0 truncate font-medium text-slate-700">{peer}</span>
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
}: {
  venueId: number;
  incoming: boolean;
  rules?: TransferRule[];
}) {
  if (!rules?.length) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {rules.map((rule) => (
        <TransferDirection
          key={rule.id}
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
            </div>
          }
        />
      ))}
    </div>
  );
}
