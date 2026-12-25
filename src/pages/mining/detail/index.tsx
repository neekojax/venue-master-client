import { useParams } from "react-router-dom";
import { Spin, Tabs } from "antd";
import { ArrowLeftRight, MapPin, Server, ShieldCheck, UserRound } from "lucide-react";
import { TransferHistory } from "../components/transfer";
import { useAssetSiteInfoList, useMiningPoolList } from "../hook";
import type { AssetSiteInfo, MiningPool } from "../type";
import AssetPoolRecordHistory from "./components/Asset-Pool-Record-History";
import HostList from "./components/Host-list";
import OperationLog from "./components/Operation-Log";
import { displayHashrate, displayNumber, splitTimestamp } from "./record-display";
import { useSettingsStore } from "@/stores";

import "./detail.css";

import { t } from "@/locales";

type Account = MiningPool & {
  venue_info?: { venue_name?: string };
  venue_name?: string;
  hosted_machine?: number;
  theoretical_hashrate?: number | string;
  asset_switch_enabled?: number;
  asset_switch_at?: string;
};

function AssetStatus({ effectiveAt }: { effectiveAt?: string }) {
  const at = splitTimestamp(effectiveAt);
  return (
    <div className="account-takeover">
      <span>
        <ShieldCheck size={16} aria-hidden />
        {t("资产接管已开启")}
      </span>
      {effectiveAt && (
        <small>
          {t("生效时间")}{" "}
          <time dateTime={effectiveAt}>
            {at.date} {at.time}
          </time>
        </small>
      )}
    </div>
  );
}

export default function MiningDetailPage() {
  const { poolId = "", venueId = "" } = useParams();
  const org = useSettingsStore((s) => s.poolType);
  const { data, isLoading } = useMiningPoolList(org, "主矿池");
  const account = (data?.data as Account[] | undefined)?.find(
    (p) => p.pool_type === org && String(p.id) === poolId,
  );
  const venue = account?.venue_info?.venue_name || account?.venue_name;
  const dedicated = account?.owner_type === 3;
  const hasTransfer = account && (account.transfer_master_id || [1, 3].includes(account.owner_type));
  const { data: assetData } = useAssetSiteInfoList(!isLoading && !dedicated);
  const site = (assetData?.data?.list as AssetSiteInfo[] | undefined)?.find(
    (site) => Number(site.venue_id) === Number(venueId) && Number(site.pool_id) === Number(poolId),
  );
  // 与账户列表一致，账户未返回接管状态时使用匹配的场地配置。
  const isAssetManaged =
    !isLoading && !dedicated && Number(account?.asset_switch_enabled ?? site?.asset_switch_enabled) === 1;

  return (
    <div className="account-detail" key={org + "/" + venueId + "/" + poolId}>
      <header className="account-summary">
        <div className="account-identity">
          <span className="account-avatar">
            <UserRound size={22} aria-hidden />
          </span>
          <div>
            <h1>{account?.pool_name || t("子账户") + " #" + poolId}</h1>
            {venue && (
              <div className="account-caption">
                <MapPin size={13} aria-hidden />
                {venue}
              </div>
            )}
          </div>
        </div>
        {account && (
          <div className="account-metrics">
            <div>
              <span>{t("理论算力")}</span>
              <strong>{displayHashrate(account.theoretical_hashrate)}</strong> PH/s
            </div>
            <div>
              <span>{t("托管机器")}</span>
              <strong>{displayNumber(account.hosted_machine)}</strong> {t("台")}
            </div>
          </div>
        )}
        {isAssetManaged && <AssetStatus effectiveAt={account?.asset_switch_at ?? site?.asset_switch_at} />}
      </header>
      <Tabs
        className="account-tabs"
        defaultActiveKey="log"
        tabBarGutter={28}
        items={[
          {
            key: "log",
            label: t("算力变更"),
            icon: <ArrowLeftRight size={16} aria-hidden />,
            children: isLoading ? (
              <div className="account-loading">
                <Spin />
              </div>
            ) : (
              <>
                {hasTransfer && <TransferHistory account={account} />}
                {!dedicated && <OperationLog />}
                {isAssetManaged && <AssetPoolRecordHistory />}
              </>
            ),
          },
          {
            key: "host",
            label: t("托管信息"),
            icon: <Server size={16} aria-hidden />,
            children: <HostList />,
          },
        ]}
      />
    </div>
  );
}
