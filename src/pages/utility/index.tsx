import { ArrowUpRight } from "lucide-react";
import { BUSINESS_SYSTEMS, UTILITY_TOOLS } from "./constants";
import { externalUrl } from "@/utils/externalUrl";

import styles from "./utility.module.css";

import { t } from "@/locales";

export default function UtilityTools() {
  return (
    <div className={styles.page}>
      <h1 className="sr-only">{t("实用工具")}</h1>
      <section aria-labelledby="system-heading">
        <h2 id="system-heading">{t("业务系统")}</h2>
        <div className={styles.systems}>
          {BUSINESS_SYSTEMS.map((system) => (
            <a
              key={system.id}
              href={externalUrl(system.url)}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.system}
              data-system={system.id}
            >
              <img className={styles.illustration} src={system.illustration} alt="" />
              <h3>{system.name}</h3>
              <p>{system.description}</p>
              <span className={styles.enter}>
                {t("进入系统")}
                <ArrowUpRight size={16} aria-hidden />
              </span>
              <span className="sr-only">{t("在新标签页打开")}</span>
            </a>
          ))}
        </div>
      </section>

      <section aria-labelledby="tools-heading">
        <h2 id="tools-heading">{t("行业工具")}</h2>
        <div className={styles.tools}>
          {UTILITY_TOOLS.map((tool) => (
            <a
              key={tool.id}
              href={externalUrl(tool.url)}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.tool}
            >
              <div className={styles.toolHeader}>
                <span className={`${styles.icon} ${tool.iconClass}`} aria-hidden>
                  {tool.icon}
                </span>
                <span className={styles.source}>
                  {new URL(tool.url).hostname.replace(/^www\./, "")}
                  <ArrowUpRight size={17} aria-hidden />
                  <span className="sr-only">{t("在新标签页打开")}</span>
                </span>
              </div>
              <h3>{tool.name}</h3>
              <p>{tool.description}</p>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
