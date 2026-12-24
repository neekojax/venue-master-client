import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Dropdown, type MenuProps, message } from "antd";
import { ChevronUp, KeyRound, LogOut, Mail, UserRound } from "lucide-react";
import { useEmailVerification } from "./email-verification";
import { ROUTE_PATHS } from "@/constants/common";

import styles from "./user-avatar.module.css";

import { logoutCurrent } from "@/helper/login-session";
import { t } from "@/locales";

interface UserAvatarProps {
  collapsed?: boolean;
  standalone?: boolean;
  onNavigate?: () => void;
}

export default function UserAvatar({ collapsed, standalone, onNavigate }: UserAvatarProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const username = localStorage.getItem("user") || localStorage.getItem("username") || t("用户");
  const [initial] = username.trim().toUpperCase();
  const verification = useEmailVerification(username);
  const title = t("个人中心");
  const items: MenuProps["items"] = [
    ...(verification.applicable
      ? [
          {
            key: "email",
            icon: <Mail size={16} aria-hidden="true" />,
            label: t("邮箱认证"),
            onClick: verification.show,
          },
        ]
      : []),
    {
      key: "password",
      icon: <KeyRound size={16} aria-hidden="true" />,
      label: t("修改密码"),
      onClick: () => navigate(ROUTE_PATHS.user),
    },
    { type: "divider" },
    {
      key: "logout",
      danger: true,
      icon: <LogOut size={16} aria-hidden="true" />,
      label: t("退出登录"),
      onClick: async () => {
        try {
          await logoutCurrent();
        } catch (error) {
          message.error(error instanceof Error ? error.message : t("操作失败，请稍后再试"));
        }
      },
    },
  ];

  return (
    <>
      {verification.dialog}
      <div className={standalone ? styles.standalone : styles.footer} data-collapsed={collapsed}>
        <Dropdown
          menu={{ items, onClick: onNavigate }}
          trigger={["click"]}
          placement={standalone ? "bottomLeft" : "topLeft"}
          overlayClassName={styles.popup}
          open={open}
          onOpenChange={setOpen}
          autoFocus
        >
          <button
            type="button"
            className={styles.trigger}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={`${title} · ${username}`}
            title={collapsed ? `${title} · ${username}` : username}
          >
            <span className={styles.avatar} aria-hidden="true">
              {standalone || !initial ? <UserRound size={18} /> : initial}
            </span>
            {!collapsed && (
              <>
                <span className={styles.identity}>
                  <strong>{username}</strong>
                  <span>{title}</span>
                </span>
                <ChevronUp className={styles.chevron} size={15} aria-hidden="true" />
              </>
            )}
          </button>
        </Dropdown>
      </div>
    </>
  );
}
