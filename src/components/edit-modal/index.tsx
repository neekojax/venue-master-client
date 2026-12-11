import { useState } from "react";
import { Alert, type FormInstance, Modal } from "antd";
import type { EditModalAppearance } from "./appearance";

type EditModalProps<T> = {
  open: boolean;
  okText?: string;
  appearance?: EditModalAppearance;
  onCreate: (values: T) => Promise<unknown>;
  onCancel: () => void;
  initialValues: T;
  title: string; // 传入标题以适应不同场景
  FormComponent: React.FC<{ initialValues: T; onFormInstanceReady: (form: FormInstance) => void }>; // 传入表单组件
};

export default function EditModal<T>({
  open,
  okText,
  appearance,
  onCreate,
  onCancel,
  initialValues,
  title,
  FormComponent,
}: EditModalProps<T>) {
  const [formInstance, setFormInstance] = useState<FormInstance>();
  const [loading, setLoading] = useState(false);

  const [submitError, setSubmitError] = useState("");

  return (
    <Modal
      {...appearance}
      title={title} // 使用传入的标题
      open={open}
      okText={okText}
      destroyOnClose
      maskClosable={false}
      onCancel={() => {
        if (!loading) onCancel();
      }}
      afterClose={() => setSubmitError("")}
      confirmLoading={loading}
      cancelButtonProps={{ disabled: loading }}
      onOk={async () => {
        if (!formInstance || loading) return;
        setLoading(true);
        setSubmitError("");
        try {
          const values = await formInstance.validateFields();
          await onCreate(values);
          formInstance.resetFields();
        } catch (error) {
          // 本地校验由表单标示具体字段，接口错误在弹框内持续显示，保留已填内容。
          if (error instanceof Error) setSubmitError(error.message);
        } finally {
          setLoading(false);
        }
      }}
    >
      {submitError && <Alert className="mt-3" type="error" showIcon message={submitError} />}
      <FormComponent
        initialValues={initialValues}
        onFormInstanceReady={(form) => {
          setFormInstance(form);
        }}
      />
    </Modal>
  );
}
