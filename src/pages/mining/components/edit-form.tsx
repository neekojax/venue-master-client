import { useEffect } from "react";
import { Form, type FormInstance, Input, InputNumber, Radio, Select } from "antd";
import type { MiningPool } from "../type.tsx";
import { useSelector, useSettingsStore } from "@/stores";

import { getLanguage, t } from "@/locales";
import { useVenueList } from "@/pages/venue/hook/hook.ts";

const { Option } = Select;

interface EditFormProps {
  initialValues: MiningPool;
  onFormInstanceReady: (instance: FormInstance<MiningPool>) => void;
}

//
const formFields = [
  { label: t("场地"), name: "venue_id", component: Select },
  { label: t("子账户"), name: "pool_name", component: Input },
  { label: t("场地主体"), name: "pool_type", component: Input },
  // {
  //   label: "场地主体",
  //   name: "pool_type",
  //   component: Select,
  //   options: [
  //     { value: "CANG", label: "CANG" },
  //     { value: "NS", label: "NS" },
  //     { value: "ND", label: "ND" },
  //     { value: "KZ", label: "KZ" },
  //   ],
  // },
  {
    label: t("所属国家"),
    name: "country",
    component: Input,
  },
  // {
  //   label: "能耗比",
  //   name: "energy_ratio",
  //   component: Input,
  // },
  // {
  //   label: "基础托管费",
  //   name: "basic_hosting_fee",
  //   component: Input,
  // },
  { label: t("主链接"), name: "master_link", component: Input },
  { label: t("备用链接"), name: "backup_link", component: Input },
];

// 新增时必须手动选择；编辑时由表单回填已保存的值，0 也是有效选择。
export function CoolingModeField() {
  return (
    <Form.Item
      label={t("散热模式")}
      name="heat_diss_mode"
      rules={[{ required: true, message: t("请选择散热模式") }]}
    >
      <Radio.Group
        options={[
          { value: 1, label: t("风冷") },
          { value: 2, label: t("水冷") },
          { value: 0, label: t("其他") },
        ]}
      />
    </Form.Item>
  );
}

export default function EditForm({ initialValues, onFormInstanceReady }: EditFormProps) {
  const [form] = Form.useForm();
  const isOverclocked = Form.useWatch("is_overclocked", form);
  const showNDPoolType = useSettingsStore((state) => state.poolType);
  useEffect(() => {
    form.setFieldsValue({ pool_type: showNDPoolType });
    // if (showNDPoolType == "CANG") {
    //   form.setFieldsValue({ pool_type: 'CANGO' });
    // }
  }, [showNDPoolType]);

  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const { data: venueList } = useVenueList(poolType);

  useEffect(() => {
    onFormInstanceReady(form);
  }, [form, onFormInstanceReady]);

  return (
    <Form
      layout="horizontal"
      form={form}
      name="form_in_modal"
      initialValues={initialValues}
      preserve={false}
      labelAlign="left"
      labelWrap
      labelCol={{ flex: getLanguage() === "en" ? "0 0 150px" : "0 0 100px" }}
      wrapperCol={{ flex: 10 }}
      className="mt-4"
    >
      {formFields.map((field) => (
        <Form.Item
          key={field.name}
          label={field.label}
          name={field.name}
          rules={
            field.name === "backup_link"
              ? []
              : [
                  {
                    required: true,
                    ...(field.name === "master_link" && { type: "string" as const, whitespace: true }),
                    message: t("请输入{{label}}", { label: field.label }),
                  },
                ]
          }
        >
          {field.component === Select && field.name === "venue_id" ? (
            // 使用 venueList 渲染场地选择
            <Select placeholder={t("请选择 {{label}}", { label: field.label })}>
              {venueList?.data?.map((venue: { id: number; venue_name: string }) => (
                <Option key={venue.id} value={venue.id}>
                  {" "}
                  {/* 使用 venue.id 和 venue.venue_name */}
                  {venue.venue_name}
                </Option>
              ))}
            </Select>
          ) : (
            // : field.component === Select ? (
            //   <Select placeholder={`请选择 ${field.label}`}>
            //     {field.options?.map((option) => (
            //       <Option key={option.value} value={option.value}>
            //         {option.label}
            //       </Option>
            //     ))}
            //   </Select>
            // )
            <Input
              placeholder={
                field.name === "backup_link"
                  ? t("选填，可稍后添加")
                  : t("请输入{{label}}", { label: field.label })
              }
              disabled={field.name === "pool_type"}
              // value={field.value}
            />
          )}
        </Form.Item>
      ))}

      <Form.Item label={t("账户归属")} name="owner_type" initialValue={2} rules={[{ required: true }]}>
        <Select>
          <Option value={0}>{t("自营")}</Option>
          <Option value={1}>{t("客户")}</Option>
          <Option value={2}>{t("合资")}</Option>
        </Select>
      </Form.Item>

      <CoolingModeField />

      <Form.Item
        label={t("是否变频")}
        name="is_overclocked"
        rules={[{ required: true, message: t("请选择是否变频") }]}
      >
        <Radio.Group
          options={[
            { label: t("否"), value: 0 },
            { label: t("是"), value: 1 },
          ]}
          onChange={(e) => {
            if (e.target.value !== 1) {
              form.setFieldValue("overclock_hashrate_per_machine", null);
            }
          }}
        />
      </Form.Item>

      {isOverclocked === 1 ? (
        <Form.Item
          label={t("变频单机算力")}
          name="overclock_hashrate_per_machine"
          rules={[{ required: true, message: t("请输入变频单机算力") }]}
        >
          <InputNumber className="w-full" min={0} step={0.01} placeholder={t("请输入变频单机算力")} />
        </Form.Item>
      ) : null}
    </Form>
  );
}
