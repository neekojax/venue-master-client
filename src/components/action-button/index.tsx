import { useState } from "react";
import { PlusOutlined } from "@ant-design/icons";
import { Button, message } from "antd";
import EditModal from "../edit-modal/index.tsx";

import { t } from "@/locales";

// 定义模式的枚举
export enum ActionButtonMode {
  ADD = "add",
  EDIT = "edit",
}

type ActionButtonProps<T> = {
  label: string; // 按钮的标签文本
  okText?: string;
  initialValues: T; // 初始值，能够根据外部传入的类型进行调整
  onSubmit: (values: T) => Promise<void>; // 提交处理函数
  FormComponent: React.FC<{ initialValues: T; onFormInstanceReady: (form: any) => void }>; // 传入表单组件
  mode: ActionButtonMode; // 新增的模式属性
};

export const ActionButton = <T,>({
  label,
  okText,
  initialValues,
  onSubmit,
  FormComponent,
  mode,
}: ActionButtonProps<T>) => {
  const [open, setOpen] = useState(false);

  const handleModalOpen = () => setOpen(true);
  const handleModalClose = () => setOpen(false);

  const handleSubmit = async (values: T) => {
    try {
      await onSubmit(values);
      // message.success(`${label}成功`);
      handleModalClose();
    } catch (error) {
      // @ts-ignore
      message.error(t("{{label}}失败: {{message}}", { label: label, message: error.message }));
    }
  };

  return (
    <>
      {mode === ActionButtonMode.ADD ? (
        <Button
          type="primary"
          ghost
          size="small"
          icon={<PlusOutlined style={{ color: "white" }} />}
          style={{
            backgroundColor: "#40A9FF",
            borderColor: "#40A9FF",
            color: "#FFFFFF",
          }}
          onClick={handleModalOpen}
        >
          {label}
        </Button>
      ) : (
        <Button type="link" size="small" onClick={handleModalOpen}>
          {t("编辑")}
        </Button>
      )}
      <EditModal
        open={open}
        initialValues={initialValues}
        onCreate={handleSubmit}
        okText={okText}
        onCancel={handleModalClose}
        title={label}
        FormComponent={FormComponent} // 传递表单组件
      />
    </>
  );
};

export default ActionButton;
