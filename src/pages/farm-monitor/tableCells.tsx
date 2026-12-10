import type { ReactNode } from "react";
import { Tag, Typography } from "antd";
import { formatSnapshotText } from "./utils";

import "./snapshotTableColumns.css";

import { t } from "@/locales";

export function renderCopyableCell(value: string | number | null | undefined, content?: ReactNode) {
  const text = formatSnapshotText(value);
  if (!text.trim() || text === "-") return <span className="text-gray-400">-</span>;

  return (
    <span className="flex min-w-0 items-center">
      <span className="min-w-0 truncate" title={text}>
        {content ?? text}
      </span>
      <Typography.Text
        className="snapshot-copy-action"
        copyable={{ text, tooltips: [t("复制"), t("已复制")] }}
      />
    </span>
  );
}

export function renderWorkerTag(value?: string) {
  if (!value?.trim()) {
    return <span className="text-gray-400">-</span>;
  }
  return (
    <Tag
      color="processing"
      className="!m-0 max-w-full truncate !rounded-full !border-0 !px-2 !py-0 !text-xs"
      title={value}
    >
      {value}
    </Tag>
  );
}

export function renderMacCell(value?: string) {
  return renderCopyableCell(
    value,
    <Typography.Link className="!text-[#1677ff] !text-xs hover:!text-[#4096ff]">{value}</Typography.Link>,
  );
}
