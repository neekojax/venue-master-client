import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GlobalOutlined } from "@ant-design/icons";
import { Select } from "antd";
import { ROUTE_PATHS } from "@/constants/common";
import { setPoolType, useSelector, useSettingsStore } from "@/stores";

import styles from "./header.module.css";

import { t } from "@/locales";

export default function PoolSelect() {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const navigate = useNavigate();
  // Select 内部的搜索框在鼠标选择后也会匹配 :focus-visible。
  const [mouseFocus, setMouseFocus] = useState(false);

  const handleChange = (value: string) => {
    setPoolType(value);
    navigate(ROUTE_PATHS.landing);
  };

  // 实时读取 organizations 并监听更新（CANGO 的 value 设为 CANG）
  const [orgs, setOrgs] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(
        localStorage.getItem("organizations") || localStorage.getItem("groups") || "[]",
      );
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const handlePermissionUpdated = (evt: Event) => {
      const e = evt as CustomEvent<any>;
      const groups = e.detail?.groups;
      if (Array.isArray(groups)) {
        setOrgs(groups); // 不做排序，保持后端返回的原顺序
      }
    };
    const handleStorage = (evt: StorageEvent) => {
      if (evt.key === "organizations" || evt.key === "groups") {
        try {
          const parsed = JSON.parse(
            localStorage.getItem("organizations") || localStorage.getItem("groups") || "[]",
          );
          if (Array.isArray(parsed)) {
            setOrgs(parsed); // 不做排序，保持缓存中的原顺序
          }
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener("permission_ids_updated", handlePermissionUpdated as EventListener);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("permission_ids_updated", handlePermissionUpdated as EventListener);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const options = useMemo(
    () => orgs.map((org) => ({ value: org === "CANGO" ? "CANG" : org, label: org })),
    [orgs],
  );

  // 监听 options 和 poolType，如果当前 poolType 不在选项列表中，则默认选中第一个并更新全局状态
  useEffect(() => {
    if (options.length && !options.some((opt) => opt.value === poolType)) {
      setPoolType(options[0].value);
    }
  }, [options, poolType]);

  return (
    <Select
      aria-label={t("切换组织")}
      className={`custom-select ${styles.organization}`}
      data-mouse-focus={mouseFocus}
      onMouseDown={() => setMouseFocus(true)}
      onKeyDown={() => setMouseFocus(false)}
      onBlur={() => setMouseFocus(false)}
      suffixIcon={<GlobalOutlined />}
      size="middle"
      value={poolType}
      onChange={handleChange}
      options={options}
    />
  );
}
