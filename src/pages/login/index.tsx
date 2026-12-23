import { useEffect, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { Dropdown } from "antd";
import { Check, ChevronDown, Moon, Pause, Play, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import LoginForm from "./components/login-form";
import LoginTerrain from "./components/login-terrain";
import artwork from "./login-art.svg";

import styles from "./login.module.css";

import { LANGUAGES, setLanguage, t } from "@/locales";

function LoginHeadline() {
  const topics = [
    { label: t("实时算力"), icon: "stack" },
    { label: t("矿机异常"), icon: "alert" },
    { label: t("每日收益"), icon: "coin" },
    { label: t("场地状态"), icon: "site" },
    { label: t("运营效率"), icon: "yield" },
  ];
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setActive((index) => (index + 1) % topics.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [playing, topics.length]);

  return (
    <>
      <h1 className={styles.headline}>
        {t("随时掌握")}
        <span className={styles.topics}>
          {topics.map(({ label, icon }, index) => {
            // 中文按词、英文按空格分开，在标题中间插入对应的图标。
            const split = label.includes(" ") ? label.indexOf(" ") : 2;
            return (
              <span key={icon} aria-hidden={index !== active}>
                {label.slice(0, split)}
                <svg className={icon === "stack" ? styles.stack : undefined} aria-hidden="true">
                  <use href={`${artwork}#${icon}`} />
                </svg>
                {label.slice(split).trim()}
              </span>
            );
          })}
        </span>
      </h1>
      <div className={styles.indicators} role="group" aria-label={t("选择展示主题")}>
        {topics.map(({ label, icon }, index) => (
          <button
            key={icon}
            type="button"
            aria-label={label}
            aria-pressed={active === index}
            onClick={() => setActive(index)}
          />
        ))}
        <button
          type="button"
          className={styles.playback}
          aria-label={playing ? t("暂停轮播") : t("播放轮播")}
          onClick={() => setPlaying((value) => !value)}
        >
          {playing ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
        </button>
      </div>
    </>
  );
}

function LoginLanguageSwitch({ language }: { language: string }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const label = language === "en" ? "Language" : "语言";
  const items = LANGUAGES.map(({ value, label }) => ({
    key: value,
    role: "menuitemradio",
    "aria-checked": language === value,
    label: (
      <span className={styles.languageOption} lang={value === "zh" ? "zh-CN" : "en"} translate="no">
        {label}
        {language === value && <Check size={16} strokeWidth={2.2} aria-hidden="true" />}
      </span>
    ),
    onClick: () => {
      setLanguage(value, { reload: false });
      trigger.current?.focus({ preventScroll: true });
    },
  }));

  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      autoFocus
      open={open}
      onOpenChange={setOpen}
      getPopupContainer={(node) => node.parentElement ?? document.body}
      overlayClassName={styles.languageMenu}
      menu={{ items, "aria-label": label, selectable: false }}
    >
      <button
        ref={trigger}
        type="button"
        className={styles.language}
        aria-label={language === "en" ? "Language, English" : "语言，中文"}
        aria-haspopup="menu"
        aria-expanded={open}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className={styles.languageText} translate="no" aria-hidden="true">
          <span>中文</span>
          <span>English</span>
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
    </Dropdown>
  );
}

export default function Login() {
  const { isDarkMode, setTheme } = useTheme();
  const { i18n } = useTranslation();

  return (
    <div className={styles.page}>
      <Helmet>
        <title>
          {t("登录页 |")} {import.meta.env.VITE_APP_TITLE_SUFFIX}
        </title>
      </Helmet>
      <LoginTerrain />
      <header className={styles.header}>
        <div className={styles.wordmark}>
          <svg aria-hidden="true">
            <use href={`${artwork}#mark`} />
          </svg>
          Mining Ops
        </div>
        <div className={styles.headerActions}>
          <LoginLanguageSwitch language={i18n.language} />
          <button
            type="button"
            className={styles.themeToggle}
            aria-label={isDarkMode ? t("切换至浅色模式") : t("切换至深色模式")}
            onClick={() => setTheme(isDarkMode ? "light" : "dark")}
          >
            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </div>
      </header>
      <main className={styles.main}>
        <svg className={styles.logo} viewBox="0 0 100 104" aria-hidden="true">
          <use href={`${artwork}#logo`} />
        </svg>
        <LoginHeadline />
        <LoginForm />
      </main>
    </div>
  );
}
