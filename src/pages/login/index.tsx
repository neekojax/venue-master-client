import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Moon, Pause, Play, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import LoginForm from "./components/login-form";
import LoginTerrain from "./components/login-terrain";
import artwork from "./login-art.svg";

import styles from "./login.module.css";

import { t } from "@/locales";

const topics = [
  { label: t("实时算力"), icon: "stack" },
  { label: t("矿机异常"), icon: "alert" },
  { label: t("每日收益"), icon: "coin" },
  { label: t("场地状态"), icon: "site" },
  { label: t("运营效率"), icon: "yield" },
];

function LoginHeadline() {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setActive((index) => (index + 1) % topics.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [playing]);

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

export default function Login() {
  const { isDarkMode, setTheme } = useTheme();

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
        <button
          type="button"
          aria-label={isDarkMode ? t("切换至浅色模式") : t("切换至深色模式")}
          onClick={() => setTheme(isDarkMode ? "light" : "dark")}
        >
          {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
        </button>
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
