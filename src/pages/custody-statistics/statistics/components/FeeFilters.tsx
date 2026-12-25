import { useState } from "react";
import { Button, Checkbox, Input, Popover, Segmented, Select, Switch } from "antd";
import { Columns3, Search } from "lucide-react";
import { defaultFilters, type FeeRecord, type Filters } from "../fees";
import { defaultKeys, fields } from "./columns";

import { t } from "@/locales";

type Key = keyof FeeRecord;
interface Props {
  filters: Filters;
  onChange: (next: Filters) => void;
  options: { label: string; value: number }[];
  visible: Key[];
  setVisible: (keys: Key[]) => void;
  monthly: boolean;
  showDates: boolean;
  filtered: boolean;
}

export default function FeeFilters({
  filters,
  onChange,
  options,
  visible,
  setVisible,
  monthly,
  showDates,
  filtered,
}: Props) {
  const [search, setSearch] = useState("");
  const update = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const discounts = ["全部状态", "打折", "不变", "分润"].map((value) => ({ value, label: t(value) }));
  const settings = fields.filter(
    (field) =>
      !(monthly && field.key === "hash") &&
      (showDates || field.key !== "date") &&
      field.label.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <div className="fee-filters">
      <label className="fee-favorites">
        <Switch
          checked={filters.favorites}
          onChange={(favorites) => update({ favorites })}
          size="small"
          aria-label={t("我的收藏")}
        />
        {t("我的收藏")}
      </label>
      <Select<number[]>
        mode="multiple"
        className="fee-site-select"
        allowClear
        showSearch
        maxTagCount="responsive"
        optionFilterProp="label"
        placeholder={t("场地筛选")}
        aria-label={t("场地筛选")}
        popupMatchSelectWidth={300}
        options={options}
        value={filters.venues}
        onChange={(venues) => update({ venues })}
        maxTagPlaceholder={(omitted) => t("已选 {{length}} 个", { length: omitted.length })}
      />
      <Select<Filters["discount"]>
        className="fee-status-select"
        aria-label={t("折扣状态")}
        value={filters.discount}
        options={discounts}
        onChange={(discount) => update({ discount })}
      />
      <Segmented
        options={[
          { value: 0, label: t("全部") },
          { value: 1, label: t("高托管费") },
        ]}
        value={filters.highOnly ? 1 : 0}
        onChange={(value) => update({ highOnly: !!value })}
      />
      {filtered && (
        <Button type="link" className="fee-reset" onClick={() => onChange(defaultFilters)}>
          {t("重置")}
        </Button>
      )}
      <Popover
        trigger="click"
        placement="bottomRight"
        onOpenChange={() => setSearch("")}
        content={
          <div className="fee-columns">
            <div className="fee-columns-heading">
              <strong>{t("显示列")}</strong>
              <Button size="small" type="link" onClick={() => setVisible(defaultKeys)}>
                {t("恢复默认")}
              </Button>
            </div>
            <Input
              allowClear
              prefix={<Search size={14} />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("搜索列...")}
              aria-label={t("搜索列...")}
            />
            <div className="fee-column-list">
              {settings.map(({ key, label }) => (
                <Checkbox
                  key={key}
                  checked={visible.includes(key)}
                  disabled={key === "venue_name"}
                  onChange={(e) =>
                    setVisible(e.target.checked ? [...visible, key] : visible.filter((k) => k !== key))
                  }
                >
                  {label}
                </Checkbox>
              ))}
              {!settings.length && <span className="fee-muted">{t("暂无匹配数据")}</span>}
            </div>
          </div>
        }
      >
        <Button className="fee-column-button" icon={<Columns3 size={15} />}>
          {t("表头设置")}
        </Button>
      </Popover>
    </div>
  );
}
