import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Form, type FormProps, Input } from "antd";
import CryptoJS from "crypto-js";
import { CircleAlert, CircleX, Eye, EyeOff } from "lucide-react";
import { useLogin } from "../api";
import { LoginError } from "../login-result";
import { saveLogin } from "../save-login";
import type { LoginField } from "../type";
import { ROUTE_PATHS } from "@/constants/common";

import styles from "../login.module.css";

import { getLanguage, t } from "@/locales";

const initialLanguage = getLanguage();

export default function LoginForm() {
  const navigate = useNavigate();
  const { mutate: onLogin, isPending } = useLogin();
  const [form] = Form.useForm<LoginField>();
  const [validationMessage, setValidationMessage] = useState("");

  const [loginError, setLoginError] = useState<LoginError | null>(null);

  const handleFieldsChange: FormProps<LoginField>["onFieldsChange"] = (_, fields) => {
    if (fields.some((field) => field.validating)) return;
    const invalid = fields.filter((field) => field.errors?.length);
    if (invalid.length > 1) setValidationMessage("请输入用户名和密码");
    else if (invalid.length === 1)
      setValidationMessage(invalid[0].name[0] === "name" ? "请输入用户名" : "请输入密码");
    else setValidationMessage("");
  };

  const onFinish: FormProps<LoginField>["onFinish"] = async (values) => {
    if (isPending) return;
    setLoginError(null);
    try {
      const data = await onLogin({ ...values, password: CryptoJS.MD5(values.password || "").toString() });
      await saveLogin(values.name || "", data);
      if (data.user_access_level === "special" && data.venue_id?.length) {
        location.href = ROUTE_PATHS.miningSiteDetail(data.venue_id.join(","));
        return;
      }
      // 登录时切换过语言，重新加载主应用中在模块初始化时翻译的菜单等文案。
      if (getLanguage() !== initialLanguage) {
        window.location.replace(ROUTE_PATHS.landing);
        return;
      }
      navigate(ROUTE_PATHS.landing);
      window.$notification?.success({
        className: styles.loginNotice,
        message: t("登录成功"),
        description: t("欢迎回来"),
      });
    } catch (error) {
      setLoginError(error instanceof LoginError ? error : new LoginError());
    }
  };

  const errorMessage = validationMessage
    ? t(validationMessage)
    : loginError
      ? t(loginError.message, { seconds: loginError.seconds })
      : "";

  return (
    <Form
      form={form}
      className={styles.form}
      initialValues={{ name: "", password: "" }}
      onFinish={onFinish}
      onFieldsChange={handleFieldsChange}
      onValuesChange={() => setLoginError(null)}
      validateTrigger={validationMessage ? "onChange" : []}
      scrollToFirstError={{ focus: true }}
      autoComplete="off"
      aria-label={t("登录矿业运营管理系统")}
    >
      <div className={styles.hint} role={loginError ? "alert" : "status"} aria-atomic="true">
        {errorMessage ? (
          <span className={styles.error}>
            <CircleAlert size={16} aria-hidden="true" />
            {errorMessage}
          </span>
        ) : (
          t("登录矿业运营管理系统")
        )}
      </div>
      <div className={styles.fields}>
        <Form.Item name="name" rules={[{ required: true, whitespace: true, message: t("请输入用户名") }]}>
          <Input
            variant="borderless"
            placeholder={t("用户名")}
            aria-label={t("用户名")}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            allowClear={{ clearIcon: <CircleX size={18} aria-label={t("清空用户名")} /> }}
            onPressEnter={(event) => {
              if (
                event.nativeEvent.isComposing ||
                !event.currentTarget.value ||
                form.getFieldValue("password")
              )
                return;
              event.preventDefault();
              form.focusField("password");
            }}
          />
        </Form.Item>
        <Form.Item name="password" rules={[{ required: true, message: t("请输入密码") }]}>
          <Input.Password
            variant="borderless"
            enterKeyHint="go"
            placeholder={t("密码")}
            aria-label={t("密码")}
            iconRender={(visible) => (
              <button type="button" aria-label={visible ? t("隐藏密码") : t("显示密码")}>
                {visible ? <Eye size={20} /> : <EyeOff size={20} />}
              </button>
            )}
          />
        </Form.Item>
      </div>
      <Button type="primary" htmlType="submit" block loading={isPending} autoInsertSpace={false}>
        {t("登录")}
      </Button>
    </Form>
  );
}
