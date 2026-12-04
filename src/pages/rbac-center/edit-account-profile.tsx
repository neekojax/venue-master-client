import { useState } from "react";
import { Alert, Form, Input, Modal } from "antd";
import { type AccountProfilePatch, type AuthzPrincipal, updateAccountProfile } from "./api";

interface Props {
  person: AuthzPrincipal;
  onCancel: () => void;
  onSaved: (patch: AccountProfilePatch) => void;
}

export default function EditAccountProfile({ person, onCancel, onSaved }: Props) {
  const [form] = Form.useForm<Required<AccountProfilePatch>>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const original = { username: person.name, nickname: person.nickname || "", email: person.email || "" };
  const name = (Form.useWatch("username", form) ?? original.username).trim();
  const email = (Form.useWatch("email", form) ?? original.email).trim();
  const nickname = (Form.useWatch("nickname", form) ?? original.nickname).trim();
  const emailChanged = email.toLowerCase() !== original.email.toLowerCase();
  const changes: AccountProfilePatch = {};
  if (name !== original.username) changes.username = name;
  if (nickname !== original.nickname) changes.nickname = nickname;
  if (emailChanged) changes.email = email;
  const hasChanges = Object.keys(changes).length > 0;

  const save = async () => {
    if (!hasChanges || saving) return;
    setSaving(true);
    setError("");
    try {
      await updateAccountProfile(person.principal_id, changes);
      onSaved(changes);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败，请重试");
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={`编辑基本信息 · ${person.name}`}
      okText="保存"
      cancelText="取消"
      onOk={form.submit}
      onCancel={saving ? undefined : onCancel}
      okButtonProps={{ disabled: !hasChanges }}
      cancelButtonProps={{ disabled: saving }}
      confirmLoading={saving}
      maskClosable={false}
      closable={!saving}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={original}
        onFinish={save}
        disabled={saving}
        onValuesChange={() => setError("")}
      >
        <Form.Item
          name="username"
          label="登录账号名"
          rules={[{ required: true, whitespace: true, message: "请输入登录账号名" }]}
          extra={changes.username ? "保存后，下次登录请使用新账号名。" : undefined}
        >
          <Input maxLength={30} autoComplete="off" />
        </Form.Item>
        <Form.Item name="nickname" label="姓名（昵称）">
          <Input maxLength={150} />
        </Form.Item>
        <Form.Item
          name="email"
          label="邮箱"
          rules={
            emailChanged
              ? [
                  {
                    type: "email",
                    transform: (value: string) => value.trim(),
                    message: "请输入完整的邮箱地址",
                  },
                ]
              : []
          }
          extra={
            emailChanged && email && !person.service_principal_id ? "保存后，新邮箱需由本人验证。" : undefined
          }
        >
          <Input maxLength={100} autoComplete="off" />
        </Form.Item>
        {error && <Alert type="error" showIcon message={error} />}
      </Form>
    </Modal>
  );
}
