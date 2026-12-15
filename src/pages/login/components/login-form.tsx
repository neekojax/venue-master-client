import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Form, type FormProps, Input } from "antd";
import CryptoJS from "crypto-js";
import Cookies from "js-cookie";
import { CircleAlert, CircleX, Eye, EyeOff } from "lucide-react";
import { useLogin } from "../api";
import type { LoginField } from "../type";
import { getCookieDomain, ROUTE_PATHS } from "@/constants/common";

import styles from "../login.module.css";

import { t } from "@/locales";

export default function LoginForm() {
  const navigate = useNavigate();
  const { mutate: onLogin, isPending } = useLogin();
  const [form] = Form.useForm<LoginField>();
  const [validationMessage, setValidationMessage] = useState("");

  const handleFieldsChange: FormProps<LoginField>["onFieldsChange"] = (_, fields) => {
    if (fields.some((field) => field.validating)) return;
    const errors = fields.flatMap((field) => field.errors ?? []);
    setValidationMessage(errors.length > 1 ? t("请输入用户名和密码") : (errors[0] ?? ""));
  };

  const onFinish: FormProps<LoginField>["onFinish"] = async (values) => {
    if (isPending) return;

    values.password = CryptoJS.MD5(values.password || "").toString();

    try {
      const data = await onLogin(values);
      if (data && data.data) {
        sessionStorage.removeItem("email-verification-deferred");
        localStorage.setItem("user", values?.name || "");
        localStorage.setItem("user_id", data.data.id);
        const domain = getCookieDomain();
        Cookies.set("access_token", data.data.access_token, { domain, path: "/" });
        Cookies.set("refresh_token", data.data.refresh_token, { domain, path: "/" });

        localStorage.setItem("user_access_level", data.data.user_access_level);
        localStorage.setItem("user_access_type", data.data.user_access_type);
        localStorage.setItem("venue_id", data.data.venue_id);
        if (localStorage.getItem("venue_id") && localStorage.getItem("user_access_level") == "special") {
          location.href = ROUTE_PATHS.miningSiteDetail(data.data.venue_id);
        }

        navigate(ROUTE_PATHS.landing);
        window.$notification?.success({
          className: styles.loginNotice,
          message: t("登录成功"),
          description: t("欢迎回来"),
        });
      } else {
        window.$notification?.error({
          className: styles.loginNotice,
          message: t("登录失败，请重试"),
        });
      }
    } catch (err) {
      window.$notification?.error({
        className: styles.loginNotice,
        // @ts-ignore
        message: err.toString(),
      });
    }
  };

  return (
    <Form
      form={form}
      className={styles.form}
      initialValues={{ name: "", password: "" }}
      onFinish={onFinish}
      onFieldsChange={handleFieldsChange}
      validateTrigger={validationMessage ? "onChange" : []}
      scrollToFirstError={{ focus: true }}
      autoComplete="off"
      aria-label={t("登录矿业运营管理系统")}
    >
      <div className={styles.hint} role="status" aria-atomic="true">
        {validationMessage ? (
          <span className={styles.error}>
            <CircleAlert size={16} aria-hidden="true" />
            {validationMessage}
          </span>
        ) : (
          t("登录矿业运营管理系统")
        )}
      </div>
      <div className={styles.fields}>
        <Form.Item name="name" rules={[{ required: true, message: t("请输入用户名") }]}>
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
