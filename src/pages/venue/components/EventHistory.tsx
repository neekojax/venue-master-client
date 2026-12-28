import { Link } from "react-router-dom";
import { ROUTE_PATHS } from "@/constants/common";

import { t } from "@/locales";

type HistoryProps = {
  organization: string;
  record: { id: number; venue_name: string; log_type: string; start_time: string };
};

export type EventHistorySource = HistoryProps["record"] & {
  organization: string;
  userId: string | null;
};

export default function EventHistory({ record, organization }: HistoryProps) {
  const { id, venue_name, log_type, start_time } = record;
  const source: EventHistorySource = {
    id,
    venue_name,
    log_type,
    start_time,
    organization,
    userId: localStorage.getItem("user_id"),
  };

  return (
    <Link
      to={{
        pathname: ROUTE_PATHS.eventHistory(id),
        search: `?organization=${encodeURIComponent(organization)}`,
      }}
      state={{ eventHistorySource: source }}
      className="inline-block py-1 text-blue-600 hover:underline"
      title={`${t("修改履历")} #${id}`}
    >
      {t("查看")}
    </Link>
  );
}
