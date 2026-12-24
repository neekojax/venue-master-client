import { useQuery } from "@tanstack/react-query";
import { Popover } from "antd";
import dayjs from "dayjs";
import { Activity } from "lucide-react";
import { useSettingsStore } from "@/stores";

import styles from "./header.module.css";

import { t } from "@/locales";
import { fetchHomesuanli } from "@/pages/mining/api";

export default function NetworkEfficiencyCard() {
  const poolType = useSettingsStore((state) => state.poolType);
  const yesterday = dayjs().subtract(1, "day").format("YYYY-MM-DD");
  const { data } = useQuery({
    queryKey: ["header-network-efficiency", poolType, yesterday],
    enabled: Boolean(poolType),
    queryFn: async () => (await fetchHomesuanli(poolType, yesterday)).data?.BTCNetworkPerEPower ?? null,
  });

  const title = t("昨日全网产出效率");
  const value =
    data == null || data === "" || !Number.isFinite(Number(data))
      ? "—"
      : Number(data).toLocaleString(undefined, { minimumFractionDigits: 2 });
  return (
    <>
      <div className={styles.efficiency}>
        <span className={styles.metricIcon}>
          <Activity size={18} strokeWidth={2} aria-hidden="true" />
        </span>
        <span>{title}</span>
        <span className={styles.reading}>
          <strong>{value}</strong>
          <small>BTC/EH</small>
        </span>
      </div>
      <Popover trigger="click" placement="bottom" content={`${title} ${value} BTC/EH`}>
        <button
          type="button"
          className={`${styles.control} ${styles.compactMetric}`}
          aria-label={title}
          title={title}
        >
          <Activity size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </Popover>
    </>
  );
}
