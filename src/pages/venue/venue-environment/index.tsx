import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ReloadOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Empty, Pagination, Select, Spin, Switch } from "antd";
import { ChartNoAxesCombined, Clock3, ListFilter, MapPinned } from "lucide-react";
import LocationCard from "./components/LocationCard";
import type { EnvironmentVenue } from "./environment";
import { getVenueGroups, groupProbesByLocation, isDelayed } from "./environment";
import { ROUTE_PATHS } from "@/constants/common";
import { useSelector, useSettingsStore } from "@/stores";

import "./index.css";

import { t } from "@/locales";
import { fetchVenueEnvironment } from "@/pages/venue/api";

const PAGE_SIZE = 5;

function EnvironmentMonitor({ poolType }: { poolType: string }) {
  const [venueName, setVenueName] = useState<string>();
  const [search, setSearch] = useState("");
  const [favorites, setFavorites] = useState(() => localStorage.getItem("showCollectionOnly") === "true");
  const [faultsOnly, setFaultsOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const query = useQuery({
    queryKey: ["venue-environment", poolType],
    queryFn: async (): Promise<EnvironmentVenue[]> => {
      const { data } = await fetchVenueEnvironment(poolType);
      if (!Array.isArray(data)) throw new Error(t("加载失败"));
      return data.filter((venue) => venue.environments?.length);
    },
  });

  const venues = query.data ?? [];
  const options = [...new Set(venues.map((venue) => venue.venue_name))].map((name) => ({
    label: name,
    value: name,
  }));
  const term = search.trim().toLowerCase();
  const matched = venues.filter(
    (venue) =>
      (!favorites || Number(venue.collection) === 1) &&
      (term ? venue.venue_name.toLowerCase().includes(term) : !venueName || venue.venue_name === venueName),
  );
  const groups = getVenueGroups(matched, faultsOnly);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(groups.length / PAGE_SIZE)));
  const pageGroups = groups.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div className="env-monitor">
      <div className="env-panel env-toolbar" role="search" aria-label={t("场地环境")}>
        <div className="env-controls">
          <Select
            showSearch
            allowClear
            aria-label={t("按场地名筛选")}
            placeholder={t("按场地名筛选")}
            className="env-venue-select"
            options={options}
            optionFilterProp="label"
            value={venueName}
            searchValue={search}
            onSearch={(value) => {
              setSearch(value);
              setPage(1);
            }}
            onChange={(value) => {
              setVenueName(value);
              setSearch("");
              setPage(1);
            }}
            onOpenChange={(open) => {
              if (!open) setSearch("");
            }}
          />
          <label className="env-toggle">
            <Switch
              size="small"
              aria-label={t("我的自选")}
              checked={favorites}
              onChange={(checked) => {
                setFavorites(checked);
                localStorage.setItem("showCollectionOnly", String(checked));
                setPage(1);
              }}
            />
            {t("我的自选")}
          </label>
          <label className="env-toggle">
            <Switch
              size="small"
              aria-label={t("仅看异常")}
              aria-controls="env-results"
              checked={faultsOnly}
              onChange={(checked) => {
                setFaultsOnly(checked);
                setPage(1);
              }}
            />
            {t("仅看异常")}
          </label>
        </div>
        <Button icon={<ReloadOutlined />} loading={query.isFetching} onClick={() => void query.refetch()}>
          {t("刷新数据")}
        </Button>
      </div>

      <div id="env-results" className="env-results" aria-busy={query.isFetching}>
        {query.isError && (
          <Alert
            type="error"
            showIcon
            message={t("加载失败")}
            action={
              <Button size="small" onClick={() => void query.refetch()}>
                {t("重试")}
              </Button>
            }
          />
        )}
        {query.isPending && (
          <div className="env-panel env-placeholder">
            <Spin aria-label={t("加载中")} />
          </div>
        )}
        {query.data && !groups.length && (
          <div className="env-panel env-placeholder">
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={faultsOnly && matched.length ? t("暂无异常测点") : t("暂无数据")}
            />
          </div>
        )}
        {pageGroups.map(({ venue, probes, faultCount: venueFaults }) => (
          <section className="env-panel" key={venue.venue_id} aria-labelledby={`env-venue-${venue.venue_id}`}>
            <header className="env-group-head">
              <div className="env-group-name">
                <span className="env-venue-icon" aria-hidden="true">
                  <MapPinned size={20} strokeWidth={1.7} />
                </span>
                <div>
                  <h3 id={`env-venue-${venue.venue_id}`}>
                    <Link to={ROUTE_PATHS.venueEnvironmentHistory(venue.venue_id)}>{venue.venue_name}</Link>
                  </h3>
                  <div className="env-group-counts">
                    <span>{t("{{count}} 个测点", { count: venue.environments.length })}</span>
                    {venueFaults ? (
                      <button
                        type="button"
                        className="env-fault-count"
                        aria-label={`${venue.venue_name} · ${t("仅看异常")}`}
                        aria-pressed={faultsOnly && venueName === venue.venue_name}
                        onClick={() => {
                          setFaultsOnly(!(faultsOnly && venueName === venue.venue_name));
                          setVenueName(venue.venue_name);
                          setSearch("");
                          setPage(1);
                        }}
                      >
                        <ListFilter size={13} aria-hidden="true" />
                        {t("{{count}} 个异常", { count: venueFaults })}
                      </button>
                    ) : (
                      <span>{t("{{count}} 个异常", { count: 0 })}</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="env-group-tools">
                <span className="env-updated">
                  <Clock3 size={14} aria-hidden="true" />
                  {t("最后更新:")} {venue.last_update || "—"}
                </span>
                {isDelayed(venue.last_update, now) && <span className="env-delay">{t("更新延迟")}</span>}
                <Link to={ROUTE_PATHS.venueEnvironmentHistory(venue.venue_id)} className="env-history">
                  <ChartNoAxesCombined size={16} aria-hidden="true" />
                  {t("历史趋势")}
                </Link>
              </div>
            </header>
            <div className="env-probes">
              {groupProbesByLocation(probes).map((group, groupIndex) => (
                <ul
                  className={group.length > 1 ? "env-locations env-locations-paired" : "env-locations"}
                  key={group[0].device || `${group[0].location}-${groupIndex}`}
                >
                  {group.map((probe, index) => (
                    <LocationCard
                      key={probe.device || `${probe.location}-${index}`}
                      probe={probe}
                      venueUpdatedAt={venue.last_update}
                      now={now}
                    />
                  ))}
                </ul>
              ))}
            </div>
          </section>
        ))}
        {groups.length > PAGE_SIZE && (
          <Pagination
            className="env-pagination"
            current={currentPage}
            pageSize={PAGE_SIZE}
            total={groups.length}
            showSizeChanger={false}
            onChange={setPage}
          />
        )}
      </div>
    </div>
  );
}

export default function VenueEnvironment() {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  return <EnvironmentMonitor key={poolType} poolType={poolType} />;
}
