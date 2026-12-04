import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { LockOutlined, UserOutlined } from "@ant-design/icons";
import { Button, Form, type FormProps, Input } from "antd";
import CryptoJS from "crypto-js"; // 导入 crypto-js
import Cookies from "js-cookie"; // 导入 js-cookie
import { useLogin } from "../api";
import { getCookieDomain, ROUTE_PATHS } from "@/constants/common";

import { t } from "@/locales";
import { LoginField } from "@/pages/login/type.ts";

export default function LoginForm() {
  const navigate = useNavigate();

  // const [captcha, setCaptcha] = useState("");
  // const [captchaId, setCaptchaId] = useState("");

  const { mutate: onLogin, isPending } = useLogin();

  useEffect(() => {
    // 假设你有一个函数来获取验证码数据
    // loadCaptcha();
  }, []);

  // const loadCaptcha = async () => {
  //   try {
  //     const data = await fetchCaptcha();
  //     // @ts-ignore
  //     if (data.success) {
  //       setCaptcha(data.data.captcha); // 设置 captcha 状态
  //       setCaptchaId(data.data.captchaId); // 设置 captcha Id
  //     } else {
  //       // 处理失败情况
  //       // @ts-ignore
  //       console.error("获取验证码失败:", data.message);
  //     }
  //   } catch (error) {
  //     console.error("网络错误:", error);
  //   }
  // };
  //
  // const refreshCaptcha = () => {
  //   loadCaptcha(); // 点击验证码图片时重新加载验证码
  // };

  const onFinish: FormProps<LoginField>["onFinish"] = async (values) => {
    if (isPending) return;
    // values.captchaId = captchaId;
    values.password = CryptoJS.MD5(values.password || "").toString();

    try {
      // const data = await onLogin(values);
      // localStorage.setItem("access_token", data.data.access_token);
      // localStorage.setItem("" + "refresh_token", data.data.refresh_token);
      //
      // navigate(ROUTE_PATHS.landing);
      // setTimeout(() => {
      //   window.$notification?.success({
      //     message: "登录成功",
      //     description: "欢迎回来",
      //   });
      // }, 300);

      const data = await onLogin(values); // 调用登录函数
      if (data && data.data) {
        // 确认返回的数据有效
        // console.log("data", data);
        // console.log("values", values);
        sessionStorage.removeItem("email-verification-deferred");
        localStorage.setItem("user", values?.name || "");
        localStorage.setItem("user_id", data.data.id); //保存用户id
        const domain = getCookieDomain();
        Cookies.set("access_token", data.data.access_token, { domain, path: "/" });
        Cookies.set("refresh_token", data.data.refresh_token, { domain, path: "/" });
        // 权限相关
        localStorage.setItem("user_access_level", data.data.user_access_level);
        localStorage.setItem("user_access_type", data.data.user_access_type);
        localStorage.setItem("venue_id", data.data.venue_id);
        if (localStorage.getItem("venue_id") && localStorage.getItem("user_access_level") == "special") {
          // localStorage.setItem("admin_venue_id", data.data.venue_id);
          ///venue/detail/24
          // console.log("跳转>>维修详情", ROUTE_PATHS.miningSiteDetail(data.data.venue_id))
          location.href = ROUTE_PATHS.miningSiteDetail(data.data.venue_id); // 进行导航
        }

        navigate(ROUTE_PATHS.landing); // 进行导航
        window.$notification?.success({
          message: t("登录成功"),
          description: t("欢迎回来"),
        });
      } else {
        // 处理未返回 token 的情况
        window.$notification?.error({
          message: t("登录失败，请重试"),
        });
      }
    } catch (err) {
      window.$notification?.error({
        // @ts-ignore
        message: err.toString(),
      });
    }
  };

  const onFinishFailed: FormProps<LoginField>["onFinishFailed"] = (errorInfo) => {
    console.log("Failed:", errorInfo);
  };

  return (
    <Form
      initialValues={{ username: "", password: "" }}
      onFinish={onFinish}
      onFinishFailed={onFinishFailed}
      autoComplete="off"
    >
      <Form.Item name="name" rules={[{ required: true, message: t("请输入用户名") }]}>
        <Input addonBefore={<UserOutlined />} placeholder={t("请输入用户名")} />
      </Form.Item>

      <Form.Item name="password" rules={[{ required: true, message: t("请输入密码") }]}>
        <Input.Password addonBefore={<LockOutlined />} placeholder={t("请输入密码")} />
      </Form.Item>

      {/*<Form.Item name="captcha" rules={[{ required: true, message: "请输入验证码" }]}>*/}
      {/*  <div style={{ display: "flex", alignItems: "center" }}>*/}
      {/*    <Input addonBefore={<CodeOutlined />} placeholder="请输入验证码" style={{ flex: 1 }} />*/}
      {/*    <img*/}
      {/*      src={captcha}*/}
      {/*      alt="验证码"*/}
      {/*      style={{ marginLeft: "10px", height: "40px", cursor: "pointer" }}*/}
      {/*      onClick={refreshCaptcha}*/}
      {/*    />*/}
      {/*  </div>*/}
      {/*</Form.Item>*/}

      <Form.Item>
        <Button type="primary" htmlType="submit" block loading={isPending}>
          {t("登录")}
        </Button>
      </Form.Item>
    </Form>
  );
}
