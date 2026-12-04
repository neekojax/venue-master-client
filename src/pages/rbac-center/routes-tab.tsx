import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileTextOutlined, FolderOutlined, PlusOutlined } from "@ant-design/icons";
import {
  Button,
  Drawer,
  Form,
  Input,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  type BinaryStatus,
  createFrontendRoute,
  deleteFrontendRoute,
  type FrontendRequirement,
  type FrontendRoute,
  replaceFrontendRequirements,
  type RequirementType,
  updateFrontendRoute,
} from "./api";
import { FilterBar, StatusSelect, StatusTag } from "./common";
import { useAuthzPage } from "./context";
import { branchKeys, buildMenuTree, filterMenuTree, type MenuNode } from "./menu-tree";
import { NavigationIcon } from "./navigation-icons";
const requirementLabels: Record<RequirementType, string> = {
  any: "组内任一权限即可",
  all: "组内权限全部需要",
  authenticated: "登录即可访问",
};

export default function RoutesTab() {
  const { canManage, options, permissions, publishSuccess, reader, audit } = useAuthzPage();
  const { fetchFrontendRoutes } = reader;
  const [messageApi, contextHolder] = message.useMessage();
  const [rows, setRows] = useState<FrontendRoute[]>([]);
  const [requirements, setRequirements] = useState<FrontendRequirement[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [queryKeyword, setQueryKeyword] = useState("");
  const [status, setStatus] = useState<BinaryStatus | "">("");
  const [, setSearchParams] = useSearchParams();
  const [menuType, setMenuType] = useState<FrontendRoute["route_type"] | "">("");
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([]);
  const [editing, setEditing] = useState<FrontendRoute | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [requirementsRoute, setRequirementsRoute] = useState<FrontendRoute | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();
  const [requirementsForm] = Form.useForm();
  const listRequestId = useRef(0);
  const watchedRequirements = Form.useWatch("requirements", requirementsForm);

  const load = useCallback(async () => {
    const requestId = ++listRequestId.current;
    setLoading(true);
    try {
      const allRows: FrontendRoute[] = [];
      const allRequirements: FrontendRequirement[] = [];
      let pageNumber = 1;
      let total = 0;
      do {
        const data = await fetchFrontendRoutes({ page: pageNumber, page_size: 200 });
        const batch = data.list || [];
        allRows.push(...batch);
        allRequirements.push(...(data.requirements || []));
        total = data.total || 0;
        if (batch.length === 0) break;
        pageNumber += 1;
      } while (allRows.length < total);
      if (requestId !== listRequestId.current) return;
      setRows(allRows);
      setRequirements(allRequirements);
    } catch (error: any) {
      if (requestId === listRequestId.current) messageApi.error(error.message || "加载前端页面失败");
    } finally {
      if (requestId === listRequestId.current) setLoading(false);
    }
  }, [messageApi]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (keyword.trim() !== queryKeyword) {
        setQueryKeyword(keyword.trim());
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keyword, queryKeyword]);

  const requirementsByRoute = useMemo(() => {
    const map = new Map<number, FrontendRequirement[]>();
    requirements.forEach((item) =>
      map.set(item.frontend_route_id, [...(map.get(item.frontend_route_id) || []), item]),
    );
    return map;
  }, [requirements]);
  const permissionNames = useMemo(
    () => new Map(permissions.map((item) => [item.permission_key, item.name])),
    [permissions],
  );
  const tree = useMemo(() => buildMenuTree(rows), [rows]);
  const filtering = Boolean(queryKeyword || status !== "" || menuType);
  const catalogRows = useMemo(() => {
    if (!filtering) return tree;
    const term = queryKeyword.toLowerCase();
    return filterMenuTree(
      tree,
      (row) =>
        (!menuType || row.route_type === menuType) &&
        (status === "" || row.status === status) &&
        [row.name, row.path, row.navigation].some((field) => (field || "").toLowerCase().includes(term)),
    );
  }, [tree, filtering, queryKeyword, status, menuType]);
  const availableKeys = useMemo(() => branchKeys(catalogRows), [catalogRows]);
  const showEndpoints = (permission: string) => setSearchParams({ tab: "endpoints", permission });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ status: 1 });
    setModalOpen(true);
  };
  const openEdit = (row: FrontendRoute) => {
    setEditing(row);
    form.setFieldsValue(row);
    setModalOpen(true);
  };
  const save = async () => {
    try {
      const values = await form.validateFields();
      const payload = {
        path: values.path,
        name: values.name,
        description: values.description || "",
        status: values.status,
      };
      setSaving(true);
      const result = editing
        ? await updateFrontendRoute(editing.id, payload)
        : await createFrontendRoute(payload);
      setModalOpen(false);
      publishSuccess(result.policy_version);
      await load();
    } catch (error: any) {
      if (error?.errorFields) return;
      messageApi.error(error.message || "保存前端页面失败");
    } finally {
      setSaving(false);
    }
  };

  const openRequirements = (row: FrontendRoute) => {
    setRequirementsRoute(row);
    requirementsForm.setFieldsValue({
      requirements: (requirementsByRoute.get(row.id) || []).map(({ permission_key, requirement_type }) => ({
        permission_key,
        requirement_type,
      })),
    });
  };

  const saveRequirements = async () => {
    if (!requirementsRoute) return;
    try {
      const values = await requirementsForm.validateFields();
      const list = values.requirements || [];
      if (
        list.some((item: FrontendRequirement) => item.requirement_type === "authenticated") &&
        list.length !== 1
      ) {
        messageApi.warning("“登录即可访问”不能与其他权限条件同时设置");
        return;
      }
      const normalizedList = list.map((item: FrontendRequirement) => ({
        permission_key: item.requirement_type === "authenticated" ? "" : item.permission_key,
        requirement_type: item.requirement_type,
      }));
      const keys = list.map((item: any) => `${item.permission_key}:${item.requirement_type}`);
      if (new Set(keys).size !== keys.length) {
        messageApi.warning("存在重复的页面权限要求");
        return;
      }
      Modal.confirm({
        title: "确认替换页面基础权限？",
        content:
          list.length === 0
            ? "清空后该页面不再要求基础功能权限，仍可在角色的“页面访问”中分配。"
            : "本次提交会完整替换原基础权限。若已有角色因此缺少权限，后端会拒绝修改。",
        okText: "确认替换",
        onOk: async () => {
          try {
            setSaving(true);
            const result = await replaceFrontendRequirements(requirementsRoute.id, normalizedList);
            setRequirementsRoute(null);
            publishSuccess(result.policy_version);
            await load();
          } catch (error: any) {
            messageApi.error(error.message || "替换页面权限失败");
          } finally {
            setSaving(false);
          }
        },
      });
    } catch (error: any) {
      if (!error?.errorFields) messageApi.error(error.message || "请检查页面权限要求");
    }
  };

  const columns: ColumnsType<MenuNode> = [
    {
      title: "菜单名称",
      width: 240,
      render: (_, node) => (
        <Space size={8}>
          {node.route?.route_type === "detail" ? (
            <FileTextOutlined />
          ) : node.children ? (
            <FolderOutlined />
          ) : (
            <NavigationIcon name={node.label} />
          )}
          <span title={node.route?.description}>{node.label}</span>
        </Space>
      ),
    },
    {
      title: "类型",
      width: 80,
      render: (_, { route }) => (
        <Tag>
          {!route || route.route_type === "navigation"
            ? "目录"
            : route.route_type === "detail"
              ? "详情页"
              : "页面"}
        </Tag>
      ),
    },
    {
      title: "路由路径",
      width: 240,
      render: (_, { route }) =>
        route ? (
          <Typography.Text className="authz-code" copyable>
            {route.path}
          </Typography.Text>
        ) : (
          "—"
        ),
    },
    {
      title: "基础权限",
      key: "requirements",
      render: (_, { route: row }) => {
        if (!row) return null;
        if (row.route_type === "navigation") return <span className="authz-muted">自动管理</span>;
        const list = requirementsByRoute.get(row.id) || [];
        const any = list.filter((item) => item.requirement_type === "any");
        const all = list.filter((item) => item.requirement_type === "all");
        const authenticated = list.some((item) => item.requirement_type === "authenticated");
        return (
          <div className="authz-route-requirements">
            {list.length === 0 ? (
              <span className="authz-muted">无需基础权限</span>
            ) : authenticated ? (
              <Tag color="green">登录即可访问</Tag>
            ) : (
              <>
                {any.length > 0 && (
                  <div className="authz-route-requirement-group">
                    {any.length > 1 && <span className="authz-muted">任一：</span>}
                    {any.map((item) => (
                      <Tag
                        key={item.id || `${item.permission_key}:any`}
                        color="blue"
                        title={item.permission_key}
                      >
                        <button
                          className="admin-permission-link"
                          title="查看对应接口"
                          onClick={() => showEndpoints(item.permission_key)}
                        >
                          {permissionNames.get(item.permission_key) || item.permission_key}
                        </button>
                      </Tag>
                    ))}
                  </div>
                )}
                {any.length > 0 && all.length > 0 && <span className="authz-muted">或</span>}
                {all.length > 0 && (
                  <div className="authz-route-requirement-group">
                    <span className="authz-muted">全部：</span>
                    {all.map((item) => (
                      <Tag
                        key={item.id || `${item.permission_key}:all`}
                        color="purple"
                        title={item.permission_key}
                      >
                        <button
                          className="admin-permission-link"
                          title="查看对应接口"
                          onClick={() => showEndpoints(item.permission_key)}
                        >
                          {permissionNames.get(item.permission_key) || item.permission_key}
                        </button>
                      </Tag>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        );
      },
    },
    {
      title: "状态",
      dataIndex: "status",
      width: 70,
      render: (_, { route }) => (route ? <StatusTag value={route.status} /> : null),
    },
    {
      title: "操作",
      key: "actions",
      width: 158,
      render: (_, { route: row }) =>
        row && (
          <Space size={0} className="authz-catalog-actions">
            {row.route_type !== "navigation" && (
              <Button type="link" size="small" onClick={() => openRequirements(row)}>
                {canManage ? "配置权限" : "查看权限"}
              </Button>
            )}
            {canManage && (
              <Button type="link" size="small" onClick={() => openEdit(row)}>
                编辑
              </Button>
            )}
            {canManage && (
              <Popconfirm
                title="确认禁用该前端页面？"
                okButtonProps={{ danger: true }}
                onConfirm={async () => {
                  try {
                    const result = await deleteFrontendRoute(row.id);
                    publishSuccess(result.policy_version);
                    await load();
                  } catch (error: any) {
                    messageApi.error(error.message || "禁用页面失败");
                  }
                }}
              >
                <Button type="link" size="small" danger>
                  禁用
                </Button>
              </Popconfirm>
            )}
          </Space>
        ),
    },
  ];

  return (
    <>
      {contextHolder}
      <FilterBar
        title="菜单目录"
        keyword={keyword}
        setKeyword={setKeyword}
        showSearchButton={false}
        onSearch={() => setQueryKeyword(keyword.trim())}
        onRefresh={() => void (audit ? audit.refresh() : load())}
        placeholder="页面名称或路由"
        extra={
          canManage && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              新建页面
            </Button>
          )
        }
      >
        <Select
          aria-label="菜单类型"
          value={menuType}
          onChange={setMenuType}
          style={{ width: 128 }}
          options={[
            { value: "", label: "全部类型" },
            { value: "navigation", label: "目录" },
            { value: "page", label: "页面" },
            { value: "detail", label: "详情页" },
          ]}
        />
        <StatusSelect value={status} onChange={setStatus} />
      </FilterBar>
      <div className="admin-tree-tools">
        <Button
          size="small"
          disabled={filtering || expandedKeys.length === availableKeys.length}
          onClick={() => setExpandedKeys(availableKeys)}
        >
          展开全部
        </Button>
        <Button size="small" disabled={filtering || !expandedKeys.length} onClick={() => setExpandedKeys([])}>
          收起全部
        </Button>
      </div>
      <Table<MenuNode>
        className="authz-table admin-menu-table"
        size="small"
        rowKey="key"
        dataSource={catalogRows}
        columns={columns}
        loading={loading}
        pagination={false}
        scroll={{ x: 970 }}
        expandable={{
          expandedRowKeys: filtering ? availableKeys : expandedKeys,
          indentSize: 16,
          onExpandedRowsChange: (keys) => {
            if (!filtering) setExpandedKeys([...keys]);
          },
        }}
        locale={{ emptyText: "没有匹配的菜单" }}
      />
      <Modal
        title={editing ? "编辑前端页面" : "新建前端页面"}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => void save()}
        confirmLoading={saving}
        destroyOnClose
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item
            name="path"
            label="路由路径"
            rules={[{ required: true }, { pattern: /^\//, message: "路径必须以 / 开头" }]}
          >
            <Input placeholder="/devices" />
          </Form.Item>
          <Form.Item name="name" label="页面名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="说明">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="status" label="状态" rules={[{ required: true }]}>
            <Select
              options={[
                { label: "启用", value: 1 },
                { label: "禁用", value: 0 },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
      <Drawer
        title={`页面基础权限 · ${requirementsRoute?.name || ""}`}
        open={Boolean(requirementsRoute)}
        onClose={() => setRequirementsRoute(null)}
        width={720}
        extra={
          canManage && (
            <Button type="primary" loading={saving} onClick={() => void saveRequirements()}>
              保存要求
            </Button>
          )
        }
      >
        <Typography.Paragraph type="secondary">
          页面是否展示由角色的“页面访问”配置决定。这里的基础权限用于校验角色能否分配该页面：“组内任一权限即可”需拥有该组任意一项，“组内权限全部需要”需拥有该组所有项；两组都设置时满足其中一组即可。
        </Typography.Paragraph>
        <Form form={requirementsForm} layout="vertical" disabled={!canManage}>
          <Form.List name="requirements">
            {(fields, { add, remove }) => (
              <>
                {fields.map((field) => (
                  <Space key={field.key} align="start" style={{ display: "flex", marginBottom: 8 }}>
                    {watchedRequirements?.[field.name]?.requirement_type !== "authenticated" ? (
                      <Form.Item
                        {...field}
                        name={[field.name, "permission_key"]}
                        rules={[{ required: true, message: "请选择权限" }]}
                      >
                        <Select
                          showSearch
                          optionFilterProp="label"
                          style={{ width: 350 }}
                          placeholder="选择所需权限"
                          options={permissions.map((item) => ({
                            label: `${item.name} · ${item.permission_key}`,
                            value: item.permission_key,
                          }))}
                        />
                      </Form.Item>
                    ) : (
                      <Typography.Text
                        type="secondary"
                        style={{ display: "inline-block", width: 350, paddingTop: 5 }}
                      >
                        已启用且已登录的用户均可访问
                      </Typography.Text>
                    )}
                    <Form.Item
                      {...field}
                      name={[field.name, "requirement_type"]}
                      rules={[{ required: true }]}
                    >
                      <Select
                        style={{ width: 180 }}
                        options={options.requirement_types
                          .filter((value) => value !== "authenticated" || fields.length === 1)
                          .map((value) => ({
                            label: requirementLabels[value],
                            value,
                          }))}
                      />
                    </Form.Item>
                    {canManage && (
                      <Button danger onClick={() => remove(field.name)}>
                        移除
                      </Button>
                    )}
                  </Space>
                ))}
                {canManage && (
                  <Button
                    type="dashed"
                    block
                    icon={<PlusOutlined />}
                    disabled={watchedRequirements?.some(
                      (item: FrontendRequirement) => item?.requirement_type === "authenticated",
                    )}
                    onClick={() => add({ requirement_type: "any" })}
                  >
                    添加权限要求
                  </Button>
                )}
              </>
            )}
          </Form.List>
        </Form>
      </Drawer>
    </>
  );
}
