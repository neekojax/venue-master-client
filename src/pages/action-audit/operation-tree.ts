import { operationCategories, type OperationOption } from "./model";

export type Branch = "view" | "change";
export type OperationPath = [Branch] | [Branch, string] | [Branch, string, string];
export type OperationNode = { path: OperationPath; label: string; children?: OperationNode[] };
const order = new Intl.Collator("zh-CN", { numeric: true });

export function buildBranch(type: Branch, options: OperationOption[] = []): OperationNode {
  const byBusiness = new Map<string, string[]>();
  for (const { category, name } of options) {
    const names = byBusiness.get(category);
    if (names) names.push(name);
    else byBusiness.set(category, [name]);
  }
  const children = [...byBusiness.keys()].sort(order.compare).map((business): OperationNode => ({
    path: [type, business],
    label: business,
    children: byBusiness.get(business)!.sort(order.compare).map((name) => ({
      path: [type, business, name], label: name,
    })),
  }));
  return { path: [type], label: operationCategories[type], children };
}

export function pathLabel([type, ...parts]: OperationPath) {
  return [operationCategories[type], ...parts].join(" / ");
}

function covers(parent: OperationPath, child: OperationPath) {
  return parent.length <= child.length && parent.every((part, i) => part === child[i]);
}

export function checkState(node: OperationNode, picks: OperationPath[]): "all" | "some" | "none" {
  if (picks.some((pick) => covers(pick, node.path))) return "all";
  if (!node.children?.length || !picks.some((pick) => covers(node.path, pick))) return "none";
  const children = node.children.map((child) => checkState(child, picks));
  if (children.every((state) => state === "all")) return "all";
  return children.some((state) => state !== "none") ? "some" : "none";
}

export function toggleNode(roots: OperationNode[], picks: OperationPath[], path: OperationPath, checked: boolean) {
  if (checked) return [...picks.filter((p) => !covers(path, p)), path];

  // When unchecking a descendant of a selected branch, retain its sibling subtrees.
  function remaining(node: OperationNode): OperationPath[] {
    if (!covers(node.path, path)) return [node.path];
    if (node.path.length === path.length) return [];
    return (node.children ?? []).flatMap(remaining);
  }

  return picks.flatMap((pick): OperationPath[] => {
    if (covers(path, pick)) return [];
    if (!covers(pick, path)) return [pick];
    const root = roots.find((n) => n.path[0] === pick[0]);
    const ancestor = pick.length === 1 ? root : root?.children?.find((n) => n.label === pick[1]);
    return ancestor ? remaining(ancestor) : [pick];
  });
}

// Keep names and businesses bound to their parent category even when both branches
// select a business with the same label. An empty selection leaves the list unfiltered.
export function selectionParams(picks: OperationPath[], tab: string) {
  const params: Record<string, string[]> = {};
  for (const [type, business, name] of picks) {
    const prefix = tab ? "operation" : type;
    const key = name ? prefix + "_name" : business ? prefix + "_business" : "operation_branch";
    (params[key] ??= []).push(name ?? business ?? type);
  }
  return params;
}
