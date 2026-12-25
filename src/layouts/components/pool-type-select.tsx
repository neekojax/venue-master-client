import { useEffect, useState } from "react";
import { GlobalOutlined } from "@ant-design/icons";
import { Select } from "antd";
import { useOrganizationSwitch } from "@/hooks/use-organization-switch";
import { setPoolType } from "@/stores";

import styles from "./header.module.css";

import { t } from "@/locales";

export default function PoolSelect() {
  const { poolType, options, switchOrganization } = useOrganizationSwitch();
  // Select 内部的搜索框在鼠标选择后也会匹配 :focus-visible。
  const [mouseFocus, setMouseFocus] = useState(false);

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
      onChange={switchOrganization}
      options={options}
    />
  );
}
