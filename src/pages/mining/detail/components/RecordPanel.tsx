import type { ReactNode } from "react";
import { Button, Popconfirm } from "antd";
import { type LucideIcon } from "lucide-react";
import { isOpenEnded, splitTimestamp } from "../record-display";

import { t } from "@/locales";

type RecordPanelProps = {
  title: string;
  icon: LucideIcon;
  count?: number;
  actions?: ReactNode;
  children: ReactNode;
  description?: string;
};

export function RecordPanel({ title, icon: Icon, count, actions, children, description }: RecordPanelProps) {
  return (
    <section className="record-panel" aria-label={title}>
      <header className="record-header">
        <div className="record-heading">
          <h2>
            <Icon size={18} aria-hidden />
            {title}
          </h2>
          {count != null && <span className="record-count">{t("共 {{total}} 条", { total: count })}</span>}
          {description && <span className="record-description">{description}</span>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

export function RecordTime({ value, end = false }: { value?: string; end?: boolean }) {
  if (end && isOpenEnded(value))
    return (
      <span className="record-open-end" title={value}>
        {t("长期有效")}
      </span>
    );
  const { date, time } = splitTimestamp(value);
  return (
    <time className="record-time" dateTime={value || undefined}>
      {date}
      {time && <small>{time}</small>}
    </time>
  );
}

type RecordActionsProps = {
  onEdit: () => void;
  onDelete: () => Promise<void>;
  confirmTitle: string;
  confirmText: string;
};

export function RecordActions({ onEdit, onDelete, confirmTitle, confirmText }: RecordActionsProps) {
  return (
    <div className="record-actions">
      <Button type="link" size="small" onClick={onEdit}>
        {t("修改")}
      </Button>
      <Popconfirm title={confirmTitle} onConfirm={onDelete} okText={confirmText} cancelText={t("取消")}>
        <Button type="link" size="small" danger>
          {t("删除")}
        </Button>
      </Popconfirm>
    </div>
  );
}
