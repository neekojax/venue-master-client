import type { FrontendRoute } from "./api";
import { groupRoutes } from "./route-catalog";

export interface MenuNode {
  key: string;
  label: string;
  route?: FrontendRoute;
  children?: MenuNode[];
}

export function buildMenuTree(routes: FrontendRoute[]): MenuNode[] {
  const roots: MenuNode[] = [];
  for (const [name, group] of groupRoutes(routes)) {
    const nodes = new Map(
      group.map((route) => [route.path, { key: String(route.id), label: route.name, route } as MenuNode]),
    );
    const container = group.find((route) => route.route_type === "navigation");
    const groupRoots: MenuNode[] = [];
    for (const route of group) {
      const node = nodes.get(route.path)!;
      let parent = nodes.get(route.parent_path);
      // 旧目录可能含孤立页或循环引用，归到所属导航下仍可查找和修正。
      let ancestor = parent;
      const visited = new Set([node.key]);
      while (ancestor) {
        if (visited.has(ancestor.key)) {
          parent = undefined;
          break;
        }
        visited.add(ancestor.key);
        ancestor = nodes.get(ancestor.route!.parent_path);
      }
      if (route === container) parent = undefined;
      else if (!parent && container) parent = nodes.get(container.path);
      if (parent) (parent.children ||= []).push(node);
      else groupRoots.push(node);
    }
    if (container || (groupRoots.length === 1 && groupRoots[0].label === name)) roots.push(...groupRoots);
    else roots.push({ key: "group:" + name, label: name, children: groupRoots });
  }
  return roots;
}

// 筛选时保留命中页面的上级，以便在同名页面之间识别所属菜单。
export function filterMenuTree(nodes: MenuNode[], matches: (route: FrontendRoute) => boolean): MenuNode[] {
  return nodes.flatMap((node) => {
    const children = node.children && filterMenuTree(node.children, matches);
    return children?.length || (node.route && matches(node.route))
      ? [{ ...node, children: children?.length ? children : undefined }]
      : [];
  });
}

export function branchKeys(nodes: MenuNode[]): string[] {
  return nodes.flatMap((node) => (node.children?.length ? [node.key, ...branchKeys(node.children)] : []));
}
