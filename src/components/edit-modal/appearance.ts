import type { ModalProps } from "antd";

export type EditModalAppearance = Pick<ModalProps, "className" | "width" | "centered">;

export const recordFormModal = {
  className: "record-form-modal",
  width: 680,
  centered: true,
} satisfies EditModalAppearance;
