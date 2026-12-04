import { useEffect, useId, useState } from "react";
import { CheckCircleOutlined, MailOutlined } from "@ant-design/icons";
import { Alert, Button, Input, message, Modal, Spin } from "antd";
import eventBus from "@/components/event-bus";

import styles from "./email-verification.module.css";

import { fetchGet, fetchPost } from "@/helper/fetchHelper";
import { t } from "@/locales";

interface EmailStatus {
  applicable: boolean;
  email: string;
  verified_at: string | null;
}

type Step = "address" | "code" | "verified";
const endpoint = "/profile/email-verification";
const sessionKey = "email-verification-deferred";
const errorText = (error: unknown) => (error instanceof Error ? error.message : t("请稍后重试"));

export function useEmailVerification(username: string) {
  const [status, setStatus] = useState<EmailStatus>();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("address");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"send" | "confirm" | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [messageApi, holder] = message.useMessage();
  const fieldId = useId();
  const errorId = useId();

  useEffect(() => {
    const refresh = () => setAttempt((previous) => previous + 1);
    eventBus.on("account-profile-updated", refresh);
    return () => eventBus.off("account-profile-updated", refresh);
  }, []);

  useEffect(() => {
    let active = true;
    setError("");
    fetchGet(endpoint)
      .then((result) => {
        if (!active) return;
        const next: EmailStatus = result.data;
        setStatus(next);
        setEmail(next.email || "");
        setStep(next.verified_at ? "verified" : "address");
        if (!next.applicable) setOpen(false);
        else if (!next.verified_at && sessionStorage.getItem(sessionKey) !== username) setOpen(true);
      })
      .catch((cause) => {
        if (active) setError(errorText(cause));
      });
    return () => {
      active = false;
    };
  }, [username, attempt]);

  useEffect(() => {
    if (!retryAt) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setSeconds(left);
      if (!left) setRetryAt(0);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [retryAt]);

  const close = () => {
    sessionStorage.setItem(sessionKey, username);
    setOpen(false);
  };

  const address = email.trim();
  const unchanged = Boolean(status?.verified_at && status.email.toLowerCase() === address.toLowerCase());

  const validateAddress = () => {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return true;
    setError(t("请输入完整的邮箱地址"));
    return false;
  };

  const changeStep = (next: Step) => {
    setError("");
    setCode("");
    setStep(next);
  };

  const submit = async (action: "send" | "confirm") => {
    if (busy || !validateAddress()) return;
    setError("");
    if (action === "send" && (retryAt > Date.now() || unchanged)) return;
    if (action === "confirm" && !/^\d{6}$/.test(code)) {
      setError(t("请输入 6 位数字验证码"));
      return;
    }
    setBusy(action);
    try {
      await fetchPost(
        endpoint + "/" + action,
        action === "send" ? { email: address } : { email: address, code },
      );
      if (action === "send") {
        setRetryAt(Date.now() + 60_000);
        changeStep("code");
      } else {
        setStatus({ applicable: true, email: address, verified_at: new Date().toISOString() });
        changeStep("verified");
        close();
        messageApi.success(t("邮箱验证成功"));
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(null);
    }
  };

  const title =
    step === "verified" ? t("工作邮箱已验证") : step === "code" ? t("输入邮箱验证码") : t("验证工作邮箱");
  const resendLabel = seconds ? t("{{seconds}} 秒后可重发", { seconds }) : t("重新发送");
  const errorMessage = error && (
    <div id={errorId} role="alert">
      <Alert type="error" showIcon message={error} />
    </div>
  );

  return {
    applicable: status?.applicable !== false,
    show: () => {
      setError("");
      if (!status) setAttempt((n) => n + 1);
      setOpen(true);
    },
    dialog: (
      <>
        {holder}
        <Modal
          centered
          open={open}
          onCancel={close}
          footer={null}
          width={460}
          className={styles.dialog}
          title={
            <div className={styles.heading}>
              <span
                className={step === "verified" ? styles.verifiedIcon : styles.mailIcon}
                aria-hidden="true"
              >
                {step === "verified" ? <CheckCircleOutlined /> : <MailOutlined />}
              </span>
              <span>{title}</span>
            </div>
          }
        >
          {!status ? (
            <div className={styles.loading}>
              {errorMessage || <Spin />}
              {error && <Button onClick={() => setAttempt((n) => n + 1)}>{t("重试")}</Button>}
            </div>
          ) : step === "verified" ? (
            <>
              <div className={styles.addressCard}>
                <span className={styles.caption}>{t("工作邮箱")}</span>
                <strong>{status.email}</strong>
              </div>
              <div className={styles.actions}>
                <Button
                  type="text"
                  onClick={() => {
                    setEmail(status.email);
                    changeStep("address");
                  }}
                >
                  {t("更换邮箱")}
                </Button>
                <Button type="primary" onClick={close}>
                  {t("完成")}
                </Button>
              </div>
            </>
          ) : (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void submit(step === "address" ? "send" : "confirm");
              }}
            >
              {step === "address" ? (
                <>
                  <p className={styles.description}>{t("我们会向这个地址发送一封含有 6 位验证码的邮件。")}</p>
                  <label className={styles.label} htmlFor={fieldId}>
                    {t("工作邮箱")}
                  </label>
                  <Input
                    key="address"
                    id={fieldId}
                    type="email"
                    autoComplete="email"
                    size="large"
                    value={email}
                    maxLength={100}
                    placeholder="name@company.com"
                    disabled={!!busy}
                    status={error ? "error" : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setError("");
                    }}
                  />
                  <Button
                    className={styles.inlineAction}
                    type="link"
                    disabled={!!busy || unchanged}
                    onClick={() => {
                      if (validateAddress()) changeStep("code");
                    }}
                  >
                    {t("已有验证码")}
                  </Button>
                </>
              ) : (
                <>
                  <div className={styles.recipient}>
                    <div className={styles.addressCard}>
                      <span className={styles.caption}>{t("接收邮箱")}</span>
                      <strong>{address}</strong>
                    </div>
                    <Button
                      className={styles.inlineAction}
                      type="link"
                      disabled={!!busy}
                      onClick={() => changeStep("address")}
                    >
                      {t("修改邮箱")}
                    </Button>
                  </div>
                  <label className={styles.label} htmlFor={fieldId}>
                    {t("6 位数字验证码")}
                  </label>
                  <Input
                    key="code"
                    id={fieldId}
                    className={styles.code}
                    size="large"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    value={code}
                    maxLength={6}
                    placeholder="– – – – – –"
                    disabled={!!busy}
                    status={error ? "error" : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) => {
                      setCode(event.target.value.replace(/\D/g, ""));
                      setError("");
                    }}
                  />
                  <div className={styles.delivery}>
                    <span>{t("验证码 10 分钟内有效")}</span>
                    <Button
                      type="link"
                      className={styles.inlineAction}
                      disabled={!!seconds || !!busy}
                      loading={busy === "send"}
                      onClick={() => void submit("send")}
                    >
                      {resendLabel}
                    </Button>
                  </div>
                </>
              )}
              {errorMessage}
              <div className={styles.actions}>
                <Button type="text" onClick={close}>
                  {status.verified_at ? t("关闭") : t("稍后处理")}
                </Button>
                {step === "address" ? (
                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={busy === "send"}
                    disabled={!!seconds || unchanged}
                  >
                    {seconds ? resendLabel : t("发送验证码")}
                  </Button>
                ) : (
                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={busy === "confirm"}
                    disabled={busy === "send" || code.length !== 6}
                  >
                    {t("确认验证")}
                  </Button>
                )}
              </div>
            </form>
          )}
        </Modal>
      </>
    ),
  };
}
