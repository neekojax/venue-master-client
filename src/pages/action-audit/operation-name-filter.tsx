import { useMemo, useState } from "react";
import { Button, Checkbox, Input, Modal, Segmented, Spin } from "antd";
import { ChevronDown, ChevronRight, Search, SlidersHorizontal } from "lucide-react";
import { operationCategories, useAuditPage, type OperationOption } from "./model";
import { buildBranch, checkState, pathLabel, toggleNode, type Branch, type OperationNode, type OperationPath } from "./operation-tree";

type Props = {
  value: OperationPath[];
  operationType: string;
  kind: string;
  onApply: (selection: OperationPath[]) => void;
};

function useDirectory(type: Branch, kind: string, enabled: boolean) {
  return useAuditPage<OperationOption>("action-audit/groups",
    { view: "operation_names", kind, operation_type: type },
    { enabled, staleTime: 60_000 });
}

export function OperationNameFilter({ value, operationType, kind, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [panel, setPanel] = useState<Branch | "selected">("view");
  const views = useDirectory("view", kind, open && operationType !== "change");
  const changes = useDirectory("change", kind, open && operationType !== "view");
  const roots = useMemo(() => [
    buildBranch("view", views.data?.items ?? []),
    buildBranch("change", changes.data?.items ?? []),
  ], [views.data, changes.data]);
  const activeRoot = panel === "change" ? roots[1] : roots[0];
  const directory = panel === "change" ? changes : views;
  const keyword = search.trim().toLowerCase();
  function matches(node: OperationNode): boolean {
    return !keyword || pathLabel(node.path).toLowerCase().includes(keyword) || !!node.children?.some(matches);
  }
  const visible = (activeRoot.children ?? []).filter(matches);
  const branchState = checkState(activeRoot, draft);
  const options = roots.filter((root) => !operationType || root.path[0] === operationType).map((root) => ({
    value: root.path[0],
    label: operationType ? "业务内容" : root.label,
  }));
  const selected = draft.filter((path) => {
    if (pathLabel(path).toLowerCase().includes(keyword)) return true;
    const branch = roots.find((root) => root.path[0] === path[0]);
    const node = path.length === 1 ? branch : branch?.children?.find((group) => group.label === path[1]);
    return path.length < 3 && !!node && matches(node);
  });

  function show() {
    const defaultBranch = value.length ? value[0][0] : "view";
    setDraft(value);
    setSearch("");
    setExpanded({});
    setPanel((operationType || defaultBranch) === "change" ? "change" : "view");
    setOpen(true);
  }

  function renderNode(node: OperationNode) {
    const key = JSON.stringify(node.path);
    const state = checkState(node, draft);
    const checked = state === "all";
    const toggle = (on: boolean) => setDraft((current) => toggleNode(roots, current, node.path, on));
    if (!node.children) {
      return <Checkbox key={key} checked={checked} onChange={(e) => toggle(e.target.checked)}>{node.label}</Checkbox>;
    }

    const isOpen = expanded[key] ?? Boolean(keyword);
    const Chevron = isOpen ? ChevronDown : ChevronRight;
    const scope = operationType ? node.label : pathLabel(node.path);
    return (
      <div key={key} className="audit-business-group">
        <div className="audit-business-row">
          <Checkbox aria-label={`选择整个${scope}`} checked={checked} indeterminate={state === "some"}
            onChange={(e) => toggle(e.target.checked)} />
          <button type="button" aria-label={scope} aria-expanded={isOpen}
            onClick={() => setExpanded((current) => ({ ...current, [key]: !isOpen }))}>
            <span>{node.label}</span>
            <span className="audit-business-meta">{node.children.length} 项</span>
            <Chevron size={15} aria-hidden />
          </button>
        </div>
        {isOpen && <div className="audit-business-names" role="group" aria-label={scope}>
          {node.children.length ? node.children.filter(matches).map(renderNode) :
            <div className="audit-name-status">当前条件下暂无可选操作</div>}
        </div>}
      </div>
    );
  }

  return (<>
    <Button className="audit-name-trigger" aria-haspopup="dialog" aria-expanded={open}
      title={value.length ? value.map(pathLabel).join("、") : "按业务内容或操作名称筛选"}
      icon={<SlidersHorizontal size={15} aria-hidden />} onClick={show}>
      筛选器{value.length > 0 && <span className="audit-name-count">{value.length}</span>}
    </Button>
    <Modal open={open} title={`${operationCategories[operationType] ?? "全部记录"}筛选`}
      width={640} centered className="audit-name-dialog audit-surface" destroyOnHidden
      onCancel={() => setOpen(false)}
      footer={<div className="audit-name-actions">
        <Button type="text" disabled={!draft.length} onClick={() => setDraft([])}>清空已选</Button>
        <Button onClick={() => setOpen(false)}>关闭</Button>
        <Button type="primary" onClick={() => { onApply(draft); setOpen(false); }}>应用筛选</Button>
      </div>}>
      <Segmented<Branch | "selected"> aria-label="筛选范围" value={panel}
        options={[...options,
          { value: "selected", label: `已选条件（${draft.length}）` }]}
        onChange={(next) => {
          if (next === "selected" || panel === "selected") setSearch("");
          setPanel(next);
        }} />
      <div className="audit-name-tools">
        <Input aria-label="搜索业务或操作名称" placeholder={panel === "selected" ? "搜索已选条件" : `在${activeRoot.label}中搜索业务或操作`}
          prefix={<Search size={15} aria-hidden />} allowClear value={search}
          onChange={(e) => { setSearch(e.target.value); setExpanded({}); }} />
        {!operationType && panel !== "selected" && (
          <Checkbox aria-label={`全选${activeRoot.label}`} checked={branchState === "all"} indeterminate={branchState === "some"}
            disabled={!!keyword || !activeRoot.children?.length || directory.isError}
            title={keyword ? "清除搜索后可全选本类" : undefined}
            onChange={(e) => setDraft((current) => toggleNode(roots, current, activeRoot.path, e.target.checked))}>全选本类</Checkbox>
        )}
      </div>
      <div key={panel} className="audit-name-list" role="group" aria-label={panel === "selected" ? "已选条件" : `${activeRoot.label}业务和操作`}>
        {panel === "selected" ? (
          selected.length ? selected.map((path) => (
            <Checkbox key={JSON.stringify(path)} checked onChange={() => setDraft((current) => current.filter((p) => p !== path))}>
              {pathLabel(path)}
            </Checkbox>
          )) : <div className="audit-name-status" role="status">{draft.length ? "未找到匹配项" : "尚未选择筛选条件"}</div>
        ) : directory.isError ? (
          <div className="audit-name-status" role="alert">读取业务内容失败
            <Button type="link" size="small" onClick={() => directory.refetch()}>重试</Button>
          </div>
        ) : directory.isPending ? (
          <div className="audit-name-status" role="status"><Spin size="small" /> 正在读取业务内容…</div>
        ) : visible.length ? visible.map(renderNode) : (
          <div className="audit-name-status" role="status">未找到匹配的业务或操作</div>
        )}
      </div>
    </Modal>
  </>);
}
