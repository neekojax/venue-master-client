import React from "react";
import { useParams } from "react-router-dom";
import { DatabaseOutlined, RetweetOutlined } from "@ant-design/icons";
import { Spin, Tabs } from "antd";
import { TransferHistory } from "../components/transfer";
import { useMiningPoolList } from "../hook";
import type { MiningPool } from "../type";
import { useSettingsStore } from "@/stores";

import { t } from "@/locales";
import HostList from "@/pages/mining/detail/components/Host-list.tsx";
import OperationLog from "@/pages/mining/detail/components/Operation-Log.tsx";

function AccountChanges({ organization }: { organization: string }) {
  const { poolId } = useParams();
  const { data, isLoading } = useMiningPoolList(organization, "主矿池");
  if (isLoading) return <Spin />;
  const account = (data?.data as MiningPool[] | undefined)?.find(
    (p) => p.pool_type === organization && String(p.id) === poolId,
  );
  return (
    <>
      {account && (account.transfer_master_id || [1, 3].includes(account.owner_type)) ? (
        <TransferHistory key={poolId} account={account} />
      ) : null}
      {account?.owner_type !== 3 && <OperationLog />}
    </>
  );
}

const MiningDetailPage: React.FC = () => {
  const org = useSettingsStore((s) => s.poolType);

  return (
    <div>
      {/* <div className="mb-4 text-lg font-semibold">矿池详情</div> */}
      <Tabs
        defaultActiveKey="log"
        tabBarGutter={24}
        type="line"
        size="middle"
        items={[
          {
            key: "log",
            label: (
              <>
                <RetweetOutlined /> {t("算力变更")}
              </>
            ),
            children: <AccountChanges key={org} organization={org} />,
          },
          {
            key: "host",
            label: (
              <>
                <DatabaseOutlined /> {t("托管信息")}
              </>
            ),
            children: <HostList />,
          },
        ]}
      />
    </div>
  );
};

export default MiningDetailPage;
