// Adapted from tx7do/go-wind-admin's React API audit list and detail drawer (MIT, see LICENSE).
import { useState, type FormEvent } from "react";
import { Alert, Button, Empty, Input, Pagination, Select, Spin, Tabs, Typography } from "antd";
import {
  Activity,
  ChevronRight,
  Download,
  Eye,
  FilePenLine,
  Filter,
  Fingerprint,
  List,
  LogIn,
  Network,
  PanelsTopLeft,
  Pointer,
  RefreshCw,
  Search,
  UserRound,
} from "lucide-react";
import dayjs from "dayjs";
import { DownloadActionLogs } from "./download";
import { AuditTimeFilter, auditInstant } from "./time-filter";
import { OperationNameFilter } from "./operation-name-filter";
import { useSettingsStore } from "@/stores";
import { defaultAuditFilters, emptyFilters, readAuditFilters, saveAuditFilters, type AuditFilters } from "./saved-filters";
import { selectionParams } from "./operation-tree";
import { DetailDrawer } from "./detail";
import { actorLabel, kinds, operationCategories, useAuditPage, type Group } from "./model";
import "./audit.css";

const icons = {
  page: PanelsTopLeft,
  filter: Filter,
  manual: Pointer,
  download: Download,
  login: LogIn,
};
const tabs = [
  { key: "", label: "全部记录", icon: <List size={15} aria-hidden /> },
  { key: "view", label: operationCategories.view, icon: <Eye size={15} aria-hidden /> },
  { key: "change", label: operationCategories.change, icon: <FilePenLine size={15} aria-hidden /> },
];
const triggerOptions = Object.entries(kinds).map(([value, label]) => ({ value, label }));

export default function ActionAudit() {
  const organization = useSettingsStore((s) => s.poolType);
  const account = localStorage.getItem("user_id");
  const storageKey = account && organization
    ? `action-audit-filters:v1:${encodeURIComponent(account)}:${encodeURIComponent(organization)}`
    : null;
  return <AuditList key={storageKey} storageKey={storageKey} />;
}

function AuditList({ storageKey }: { storageKey: string | null }) {
  const [applied, setApplied] = useState(() => readAuditFilters(storageKey));
  const { operationType, operationSelection, filters } = applied;
  const [draft, setDraft] = useState(filters);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Group | null>(null);
  const [anchor, setAnchor] = useState(() => auditInstant());
  const queryFilters = {
    ...filters,
    ...selectionParams(operationSelection, operationType),
    operation_type: operationType,
    end_time: filters.period ? anchor : filters.end_time,
  };
  const query = useAuditPage<Group>("action-audit/groups", { ...queryFilters, page });
  const rows = query.data?.items ?? [];

  function apply(next: AuditFilters) {
    setApplied(next);
    setPage(1);
    saveAuditFilters(storageKey, next);
  }
  function search(event: FormEvent) {
    event.preventDefault();
    apply({
      ...applied,
      filters: {
        ...filters,
        kind: draft.kind,
        operation: draft.operation.trim(),
        actor: draft.actor.trim(),
        source_ip: draft.source_ip.trim(),
        action_id: draft.action_id.trim(),
      },
    });
  }
  function reset() {
    setDraft(emptyFilters);
    apply(defaultAuditFilters);
  }
  return (
    <section className="audit-page audit-surface" aria-label="操作日志">
      <div className="audit-panel">
        <div className="audit-toolbar">
          <Tabs
            className="audit-tabs"
            aria-label="操作类型"
            activeKey={operationType}
            items={tabs}
            onChange={(next) => apply({ ...applied, operationType: next, operationSelection: [] })}
          />
          <div className="audit-toolbar-actions" role="group" aria-label="操作日志工具">
            <OperationNameFilter
              value={operationSelection}
              operationType={operationType}
              kind={filters.kind}
              onApply={(selection) => apply({ ...applied, operationSelection: selection })}
            />
            <DownloadActionLogs filters={queryFilters} />
            <Button icon={<RefreshCw size={15} />} loading={query.isFetching}
              onClick={() => {
                if (filters.period) { setAnchor(auditInstant()); setPage(1); }
                else void query.refetch();
              }}>刷新日志</Button>
          </div>
        </div>
        <AuditTimeFilter value={filters} anchor={anchor} change={(time) => {
          if (time.period) setAnchor(auditInstant());
          apply({ ...applied, filters: { ...filters, ...time } });
        }} />
        <form className="audit-filters" onSubmit={search}>
          <Input
            aria-label="搜索操作"
            prefix={<Search size={15} />}
            placeholder="操作（模糊搜索）"
            allowClear
            value={draft.operation}
            onChange={(e) => setDraft({ ...draft, operation: e.target.value })}
          />
          <Select
            className="select-placeholder-12"
            aria-label="触发方式"
            placeholder="全部触发方式"
            allowClear
            options={triggerOptions}
            value={draft.kind || undefined}
            onChange={(value) => setDraft({ ...draft, kind: value || "" })}
          />
          <Input
            aria-label="操作人"
            prefix={<UserRound size={15} />}
            placeholder="账号名称或邮箱"
            allowClear
            value={draft.actor}
            onChange={(e) => setDraft({ ...draft, actor: e.target.value })}
          />
          <Input
            aria-label="来源 IP"
            prefix={<Network size={15} />}
            placeholder="来源 IP（精确匹配）"
            allowClear
            value={draft.source_ip}
            onChange={(e) => setDraft({ ...draft, source_ip: e.target.value })}
          />
          <Input
            aria-label="动作 ID"
            prefix={<Fingerprint size={15} />}
            placeholder="动作 ID"
            allowClear
            value={draft.action_id}
            onChange={(e) => setDraft({ ...draft, action_id: e.target.value })}
          />
          <div className="audit-filter-buttons">
            <Button htmlType="submit" type="primary">
              查询
            </Button>
            <Button
              type="text"
              disabled={
                !operationType &&
                !operationSelection.length &&
                !Object.values(draft).some(Boolean) &&
                !Object.values(filters).some(Boolean)
              }
              onClick={reset}
            >
              重置
            </Button>
          </div>
        </form>
        {query.isError ? (
          <Alert
            showIcon
            type="error"
            message={query.error.message}
            action={
              <Button size="small" onClick={() => query.refetch()}>
                重试
              </Button>
            }
          />
        ) : (
          <Spin spinning={query.isFetching}>
            <div className="audit-table-scroll">
              <table className="audit-table">
                <thead>
                  <tr>
                    <th>操作</th>
                    <th>操作人</th>
                    <th>触发方式</th>
                    <th>来源 IP</th>
                    <th>动作 ID</th>
                    <th>开始时间</th>
                    <th>
                      <span className="audit-sr">详情</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const Icon =
                      icons[row.kind as keyof typeof icons] ?? Activity;
                    const actor = actorLabel(row);
                    return (
                      <tr
                        key={row.actor + "/" + row.action_id}
                        onClick={() => setSelected(row)}
                      >
                        <td>
                          <div className="audit-op">
                            <span
                              className={"audit-glyph audit-kind-" + row.kind}
                            >
                              <Icon size={18} />
                            </span>
                            <div>
                              <button
                                className="audit-op-link"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelected(row);
                                }}
                              >
                                {row.operation || "查看操作"}
                              </button>
                              {row.description && (
                                <div
                                  className="audit-description"
                                  title={row.description}
                                >
                                  {row.description}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="audit-actor">{actor}</span>
                          {row.actor_email && row.actor_email !== actor && (
                            <small className="audit-actor-email">
                              {row.actor_email}
                            </small>
                          )}
                        </td>
                        <td>
                          <span className="audit-tag">
                            {kinds[row.kind] || row.kind || "未知"}
                          </span>
                          {row.failed > 0 && (
                            <span className="audit-fail-count">
                              {row.failed} 条失败
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="audit-source-ips">
                            {row.source_ips?.length
                              ? row.source_ips.map((ip) => (
                                  <Typography.Text
                                    key={ip}
                                    copyable={{ text: ip, tooltips: ["复制来源 IP", "已复制"] }}
                                  >
                                    {ip}
                                  </Typography.Text>
                                ))
                              : "未记录"}
                          </div>
                        </td>
                        <td className="audit-action-id">
                          <Typography.Text
                            className="audit-id"
                            copyable={{ text: row.action_id, tooltips: ["复制完整动作 ID", "已复制"] }}
                          >
                            <span title={row.action_id}>
                              {row.action_id.length > 12
                                ? `${row.action_id.slice(0, 6)}…${row.action_id.slice(-4)}`
                                : row.action_id}
                            </span>
                          </Typography.Text>
                        </td>
                        <td>
                          <time
                            dateTime={row.started_at}
                            className="audit-time"
                          >
                            {dayjs(row.started_at).format("HH:mm:ss")}
                            <small>
                              {dayjs(row.started_at).format("YYYY-MM-DD")}
                            </small>
                          </time>
                        </td>
                        <td className="audit-go">
                          <ChevronRight size={16} aria-hidden />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <div className="audit-empty">
                {query.isPending ? (
                  "正在读取操作日志…"
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="没有符合条件的操作记录"
                  />
                )}
              </div>
            )}
            {query.data && (
              <footer className="audit-footer">
                <span>
                  共 <strong>{query.data.total.toLocaleString()}</strong> 条操作
                </span>
                {query.data.total > 20 && (
                  <Pagination
                    size="small"
                    current={page}
                    pageSize={20}
                    total={query.data.total}
                    showSizeChanger={false}
                    onChange={setPage}
                  />
                )}
              </footer>
            )}
          </Spin>
        )}
      </div>
      {selected && (
        <DetailDrawer
          key={selected.actor + "/" + selected.action_id}
          group={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}
