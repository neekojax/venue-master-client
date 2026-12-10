import { useState } from "react";
import { DeploymentUnitOutlined, RadarChartOutlined } from "@ant-design/icons";
import { Tabs } from "antd";
import FaultPrediction from "./prediction/FaultPrediction";
import FaultMonitoring from "./FaultMonitoring";
import useAuthRedirect from "@/hooks/useAuthRedirect";

import "./fault-workspace.css";

import { t } from "@/locales";

export default function FaultMachineMonitorPage() {
  useAuthRedirect();
  const [activeTab, setActiveTab] = useState("monitor");
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);

  return (
    <div className="fault-workspace">
      <Tabs
        className="fault-mode-tabs"
        tabBarGutter={24}
        activeKey={activeTab}
        onChange={setActiveTab}
        renderTabBar={(props, TabBar) => (
          <div className="fault-workspace-toolbar">
            <TabBar {...props} />
            <div className="fault-stats-actions" ref={setToolbar} />
          </div>
        )}
        items={[
          {
            key: "monitor",
            label: (
              <span className="fault-mode-label">
                <RadarChartOutlined />
                {t("故障监控")}
              </span>
            ),
            children: <FaultMonitoring toolbar={activeTab === "monitor" ? toolbar : null} />,
          },
          {
            key: "prediction",
            label: (
              <span className="fault-mode-label">
                <DeploymentUnitOutlined />
                {t("故障预测")}
              </span>
            ),
            children: <FaultPrediction toolbar={activeTab === "prediction" ? toolbar : null} />,
          },
        ]}
      />
    </div>
  );
}
