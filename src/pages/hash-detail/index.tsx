import { Col, Row } from "antd";
import useAuthRedirect from "@/hooks/useAuthRedirect.ts";

import HashCompletionRateHistoryTable from "@/pages/hash-detail/components/hash-completion-rate-history-table.tsx";
import HashRateHistoryTable from "@/pages/hash-detail/components/hash-rate-history-table.tsx";

export default function HashDetailPage() {
  useAuthRedirect();

  return (
    <Row gutter={24}>
      <Col span={14}>
        <HashRateHistoryTable />
      </Col>
      <Col span={10}>
        <HashCompletionRateHistoryTable />
      </Col>
    </Row>
  );
}
