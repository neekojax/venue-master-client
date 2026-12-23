import useAuthRedirect from "@/hooks/useAuthRedirect.ts";
import { useSelector, useSettingsStore } from "@/stores";

import styles from "./landing.module.css";

import FaultMonitoringCard from "@/pages/landing/components/fault-monitoring-card.tsx";
import MiningBenefitCard from "@/pages/landing/components/mining-benefit-card.tsx";
import MiningBenefitLine from "@/pages/landing/components/mining-benefit-line.tsx";
import MiningEfficiencyCard from "@/pages/landing/components/mining-efficiency-card.tsx";
import MiningPoolCard from "@/pages/landing/components/mining-pool-card.tsx";
import SystemActivityCard from "@/pages/landing/components/system-activity-card.tsx";

export default function LandingPage() {
  useAuthRedirect();

  const { poolType } = useSettingsStore(useSelector(["poolType"]));

  return (
    <div
      className={`${styles.dashboard} w-full max-w-[1920px] mx-auto grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4`}
    >
      <div className={styles.summary}>
        <MiningPoolCard poolType={poolType} />
      </div>
      <div className={styles.summary}>
        <MiningBenefitCard poolType={poolType} />
      </div>
      <div className={styles.summary}>
        <FaultMonitoringCard />
      </div>
      <div className={styles.trend}>
        <MiningEfficiencyCard poolType={poolType} />
      </div>
      <div className={styles.trend}>
        <MiningBenefitLine poolType={poolType} />
      </div>
      <div className={styles.trend}>
        <SystemActivityCard />
      </div>
    </div>
  );
}
