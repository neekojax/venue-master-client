import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Empty, Table } from "antd";
import type { FeeMode, FeeRecord } from "../fees";
import { buildColumns } from "./columns";
import ResizableHeaderCell from "./ResizableHeaderCell";
import { ROUTE_PATHS } from "@/constants/common";

import { t } from "@/locales";

const widthKey = "custody-statistics-venue-column-width";

type Props = {
  mode: FeeMode;
  rows: FeeRecord[];
  visible: (keyof FeeRecord)[];
  showDates: boolean;
  loading: boolean;
  filtered: boolean;
};

export default function CustodyStatisticsTable({ mode, rows, visible, showDates, loading, filtered }: Props) {
  const navigate = useNavigate();
  const container = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [width, setWidth] = useState(() => Number(localStorage.getItem(widthKey)) || 220);
  const [layout, setLayout] = useState({ width: 1000, height: 480 });
  const paginated = rows.length > pageSize;

  useLayoutEffect(() => {
    const node = container.current;
    if (!node) return;
    const measure = () => {
      const top = node.getBoundingClientRect().top;
      const height = Math.max(230, window.innerHeight - top - 70 - (paginated ? 64 : 0) - 52);
      setLayout({ width: node.clientWidth, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [paginated, mode, filtered]);

  useEffect(() => {
    setPage(1);
    container.current?.querySelector(".ant-table-body")?.scrollTo({ top: 0 });
  }, [rows]);

  const compact = layout.width < 720;
  const venueWidth = Math.min(width, Math.max(114, Math.floor(layout.width * 0.37)));
  const { columns, totalWidth } = useMemo(
    () =>
      buildColumns({ mode, visible, venueWidth, compact, showDates }, (next) => {
        setWidth(next);
        localStorage.setItem(widthKey, String(next));
      }),
    [mode, visible, venueWidth, compact, showDates],
  );

  return (
    <div className="fee-table" ref={container}>
      <Table<FeeRecord>
        components={{ header: { cell: ResizableHeaderCell } }}
        tableLayout="fixed"
        size="small"
        loading={loading}
        columns={columns}
        dataSource={rows}
        rowKey={(row) => `${row.venue_id}-${row.date}`}
        onRow={(row) => ({ onClick: () => navigate(ROUTE_PATHS.statisticsDetail(row.venue_id)) })}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={filtered ? t("暂无匹配数据") : t("暂无数据")}
            />
          ),
        }}
        scroll={{ x: totalWidth, y: layout.height }}
        pagination={{
          current: page,
          pageSize,
          position: ["bottomRight"],
          hideOnSinglePage: true,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 30, 50],
          showTotal: (total) => t("共 {{total}} 条", { total }),
          onChange: (next, size) => {
            setPage(size === pageSize ? next : 1);
            setPageSize(size);
          },
        }}
      />
    </div>
  );
}
