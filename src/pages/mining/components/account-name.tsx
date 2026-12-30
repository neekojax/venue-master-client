import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CopyOutlined } from "@ant-design/icons";
import { Button, message, Tag, Tooltip } from "antd";
import type { TransferRule } from "../type";
import { accountLinkClass, customerColors, transferColors } from "./account-colors";
import { TransferFlow } from "./transfer-flow";
import { ROUTE_PATHS } from "@/constants/common";

import { t } from "@/locales";

const copyText = async (text: string) => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    message.success(t("已复制"));
  } catch {
    message.error(t("复制失败"));
  }
};

export function NameCopyButton({ name }: { name: string }) {
  return (
    <Button
      type="text"
      size="small"
      className="shrink-0"
      aria-label={t("复制") + " " + name}
      icon={<CopyOutlined />}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void copyText(name);
      }}
    />
  );
}

export function AccountName({
  name,
  ownerType,
  venueId,
  accountId,
  isBackup = false,
  rules,
  layout,
  children,
}: {
  name: string;
  ownerType: number;
  venueId: number;
  accountId?: number;
  isBackup?: boolean;
  rules?: TransferRule[];
  layout?: "plain" | "withTransfers";
  children?: ReactNode;
}) {
  const compact = layout !== undefined;
  const disabledReason = isBackup ? t("备用矿池不支持查看子账户详情，请切换到主矿池查看") : undefined;
  const relation = rules?.length ? (
    <TransferFlow
      venueId={venueId}
      incoming={ownerType === 3}
      rules={rules}
      disabledReason={disabledReason}
    />
  ) : (
    children
  );
  const ownerMeta =
    ownerType === 0
      ? { label: t("自营"), color: "#2F8F5B", background: "#F0FFF4", borderColor: "#B7E4C7" }
      : ownerType === 1
        ? { label: t("客户"), ...customerColors }
        : ownerType === 3
          ? { label: t("转入"), ...transferColors }
          : { label: t("合资"), color: "#C47B16", background: "#FFF7E6", borderColor: "#FFD49F" };

  return (
    <div className={`flex w-full min-w-0 items-center ${compact ? "gap-1.5" : "gap-2"}`}>
      <div
        className={
          compact
            ? `grid shrink-0 grid-cols-[minmax(0,1fr)_20px_auto] items-center gap-x-1 [&>button]:!size-5 [&>button]:!text-slate-500 ${layout === "withTransfers" ? "w-[148px]" : "w-full"}`
            : `flex min-w-0 items-center gap-1 ${relation ? "w-[160px] shrink-0" : "max-w-full"}`
        }
      >
        <Tooltip
          title={disabledReason ? `${name} · ${disabledReason}` : name}
          placement="topLeft"
          trigger={["hover", "focus"]}
        >
          {disabledReason ? (
            <span
              aria-disabled="true"
              tabIndex={0}
              className="min-w-0 flex-1 cursor-not-allowed truncate text-slate-500"
              onClick={(event) => event.currentTarget.focus()}
            >
              {name}
            </span>
          ) : venueId > 0 && accountId ? (
            <Link to={ROUTE_PATHS.miningDetail(venueId, accountId)} className={`flex-1 ${accountLinkClass}`}>
              {name}
            </Link>
          ) : (
            <span className="min-w-0 flex-1 truncate">{name}</span>
          )}
        </Tooltip>
        <NameCopyButton name={name} />
        <Tag
          className="shrink-0"
          style={{
            marginInlineEnd: 0,
            ...(compact && { paddingInline: 5, lineHeight: "18px" }),
            color: ownerMeta.color,
            background: ownerMeta.background,
            borderColor: ownerMeta.borderColor,
          }}
        >
          {ownerMeta.label}
        </Tag>
      </div>
      {relation}
    </div>
  );
}
