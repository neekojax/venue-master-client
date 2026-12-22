import { useMemo, useState } from "react";
import { DownOutlined, SearchOutlined } from "@ant-design/icons";
import { Button, Checkbox, Select } from "antd";

import { t } from "@/locales";

interface Props {
  rows: { key: string; accountName: string; venueName: string }[];
  value: string[];
  onChange: (keys: string[]) => void;
  loading: boolean;
}

export default function AccountFilter({ rows, value, onChange, loading }: Props) {
  const [search, setSearch] = useState("");
  const options = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { accountName } of rows) {
      counts.set(accountName, (counts.get(accountName) ?? 0) + 1);
    }
    return rows
      .map(({ key, accountName, venueName }) => {
        const title = `${accountName} · ${venueName}`;
        return {
          value: key,
          label: counts.get(accountName) === 1 ? accountName : title,
          title,
          accountName,
          venueName,
        };
      })
      .sort((a, b) => a.venueName.localeCompare(b.venueName) || a.accountName.localeCompare(b.accountName));
  }, [rows]);

  const selected = new Set(value);
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = options.filter(({ title }) => words.every((word) => title.toLowerCase().includes(word)));
  const matchKeys = new Set(matches.map((option) => option.value));
  const checkedCount = matches.filter((option) => selected.has(option.value)).length;
  const allChecked = checkedCount > 0 && checkedCount === matches.length;

  function toggleMatches() {
    onChange(
      allChecked ? value.filter((key) => !matchKeys.has(key)) : [...new Set([...value, ...matchKeys])],
    );
  }

  return (
    <Select<string[], (typeof options)[number]>
      className="w-full min-w-0 max-w-[440px]"
      mode="multiple"
      aria-label={t("选择账户")}
      placeholder={t("搜索账户或场地（可多选）")}
      prefix={<SearchOutlined aria-hidden className="text-slate-400" />}
      suffixIcon={loading ? undefined : <DownOutlined aria-hidden className="pointer-events-none" />}
      loading={loading}
      disabled={loading}
      allowClear
      showSearch
      autoClearSearchValue={false}
      searchValue={search}
      onSearch={setSearch}
      onClear={() => setSearch("")}
      onOpenChange={(open) => {
        if (!open) setSearch("");
      }}
      value={value}
      onChange={onChange}
      options={options}
      filterOption={(_, option) => !!option && matchKeys.has(option.value)}
      maxTagCount="responsive"
      maxTagPlaceholder={(omitted) => `+${omitted.length}`}
      menuItemSelectedIcon={null}
      notFoundContent={t("暂无匹配数据")}
      optionRender={({ data }) => (
        <span className="flex items-center gap-2">
          <Checkbox
            aria-hidden
            tabIndex={-1}
            checked={selected.has(data.value)}
            className="pointer-events-none"
          />
          <span className="min-w-0 truncate font-medium">{data.accountName}</span>
          <span className="ml-auto max-w-[52%] truncate text-xs font-normal text-slate-500">
            {data.venueName}
          </span>
        </span>
      )}
      popupRender={(menu) => (
        <>
          <div
            className="mb-1 flex items-center gap-2 border-b border-slate-100 px-3 py-1.5"
            onMouseDown={(event) => event.preventDefault()}
          >
            <Checkbox
              checked={allChecked}
              indeterminate={checkedCount > 0 && !allChecked}
              disabled={!matches.length}
              onChange={toggleMatches}
            >
              {words.length ? t("全选匹配项") : t("全选")} ({matches.length})
            </Checkbox>
            <span role="status" className="ml-auto text-xs text-slate-500">
              {t("已选 {{length}} 个", { length: value.length })}
            </span>
            <Button
              size="small"
              type="link"
              disabled={!value.length && !search}
              onClick={() => {
                onChange([]);
                setSearch("");
              }}
            >
              {t("清空")}
            </Button>
          </div>
          {menu}
        </>
      )}
    />
  );
}
