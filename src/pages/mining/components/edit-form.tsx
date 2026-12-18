import { useEffect } from "react";
import { ApartmentOutlined, ControlOutlined, LinkOutlined, LockOutlined } from "@ant-design/icons";
import { Form, type FormInstance, Input, InputNumber, Radio, Select } from "antd";
import { FormSection } from "@/components/edit-modal/form-section";
import type { MiningPool } from "../type.tsx";
import { TransferFields } from "./transfer";
import { useSettingsStore } from "@/stores";

import { t } from "@/locales";
import { useVenueList } from "@/pages/venue/hook/hook.ts";
import type { VenueInfoParam } from "@/pages/venue/type.tsx";

interface EditFormProps {
  initialValues: MiningPool;
  onFormInstanceReady: (instance: FormInstance<MiningPool>) => void;
}

// 新增时必须手动选择；编辑时由表单回填已保存的值，0 也是有效选择。
function CoolingModeField() {
  return (
    <Form.Item
      label={t("散热模式")}
      name="heat_diss_mode"
      rules={[{ required: true, message: t("请选择散热模式") }]}
    >
      <Radio.Group
        optionType="button"
        options={[
          { value: 1, label: t("风冷") },
          { value: 2, label: t("水冷") },
          { value: 0, label: t("其他") },
        ]}
      />
    </Form.Item>
  );
}

export function PoolAccountFields({
  creating = false,
  transfer = false,
}: {
  creating?: boolean;
  transfer?: boolean;
}) {
  const org = useSettingsStore((state) => state.poolType);
  return (
    <>
      <Form.Item
        label={t("子账户")}
        name="pool_name"
        rules={[{ required: true, message: t("请输入{{label}}", { label: t("子账户") }) }]}
      >
        <Input placeholder={t("请输入{{label}}", { label: t("子账户") })} />
      </Form.Item>
      <Form.Item
        label={t("所属国家")}
        name="country"
        rules={[{ required: true, message: t("请输入{{label}}", { label: t("所属国家") }) }]}
      >
        <Input placeholder={t("请输入{{label}}", { label: t("所属国家") })} />
      </Form.Item>
      <Form.Item label={t("账户归属")} name="owner_type" initialValue={2} rules={[{ required: true }]}>
        <Select
          disabled={transfer}
          options={[
            { value: 0, label: t("自营") },
            { value: 1, label: t("客户") },
            { value: 2, label: t("合资") },
            ...((creating && org === "LN") || transfer ? [{ value: 3, label: t("转入") }] : []),
          ]}
        />
      </Form.Item>
    </>
  );
}

export function PoolOperatingFields({ maxHashrate }: { maxHashrate?: number }) {
  const form = Form.useFormInstance();
  const isOverclocked = Form.useWatch("is_overclocked", form);
  return (
    <div className="record-form-grid">
      <CoolingModeField />
      <Form.Item
        label={t("是否变频")}
        name="is_overclocked"
        rules={[{ required: true, message: t("请选择是否变频") }]}
      >
        <Radio.Group
          optionType="button"
          options={[
            { label: t("否"), value: 0 },
            { label: t("是"), value: 1 },
          ]}
          onChange={(e) => {
            if (e.target.value !== 1) form.setFieldValue("overclock_hashrate_per_machine", null);
          }}
        />
      </Form.Item>
      {isOverclocked === 1 && (
        <Form.Item
          className="pool-frequency-hashrate"
          label={t("变频单机算力")}
          name="overclock_hashrate_per_machine"
          rules={[{ required: true, message: t("请输入变频单机算力") }]}
        >
          <InputNumber
            min={0}
            max={maxHashrate}
            step={0.01}
            addonAfter="TH/s"
            placeholder={t("请输入变频单机算力")}
          />
        </Form.Item>
      )}
    </div>
  );
}

export default function EditForm({ initialValues, onFormInstanceReady }: EditFormProps) {
  const [form] = Form.useForm<MiningPool>();
  const poolType = useSettingsStore((state) => state.poolType);
  const owner = Form.useWatch("owner_type", form);
  const venue = Form.useWatch("venue_id", form);
  const { data: venueList } = useVenueList(poolType);

  useEffect(() => {
    form.setFieldValue("pool_type", poolType);
  }, [form, poolType]);

  useEffect(() => {
    onFormInstanceReady(form);
  }, [form, onFormInstanceReady]);

  return (
    <Form
      layout="vertical"
      size="middle"
      form={form}
      name="form_in_modal"
      initialValues={initialValues}
      preserve={false}
      className="record-form"
    >
      <FormSection title={t("基础信息")} icon={<ApartmentOutlined />}>
        <div className="record-form-grid-three">
          <Form.Item
            className="record-form-span-two"
            label={t("场地")}
            name="venue_id"
            rules={[{ required: true, message: t("请选择场地") }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder={t("请选择场地")}
              options={venueList?.data?.map((venue: VenueInfoParam) => ({
                value: venue.id,
                label: venue.venue_name,
              }))}
            />
          </Form.Item>
          <Form.Item
            label={t("场地主体")}
            name="pool_type"
            className="record-form-readonly"
            required={false}
            rules={[{ required: true }]}
          >
            <Input disabled suffix={<LockOutlined aria-hidden />} />
          </Form.Item>
          <PoolAccountFields creating />
        </div>
      </FormSection>

      <FormSection title={t("矿池链接")} icon={<LinkOutlined />}>
        <Form.Item
          label={t("主链接")}
          name="master_link"
          rules={[
            {
              required: true,
              type: "string",
              whitespace: true,
              message: t("请输入{{label}}", { label: t("主链接") }),
            },
          ]}
        >
          <Input placeholder={t("请输入{{label}}", { label: t("主链接") })} />
        </Form.Item>
        <Form.Item label={t("备用链接")} name="backup_link">
          <Input placeholder={t("选填，可稍后添加")} />
        </Form.Item>
      </FormSection>

      {poolType === "LN" && owner === 3 && (
        <FormSection title={t("转入关系")} icon={<ApartmentOutlined />}>
          <TransferFields venueId={venue} key={venue} />
        </FormSection>
      )}
      <FormSection title={t("运行设置")} icon={<ControlOutlined />}>
        <PoolOperatingFields />
      </FormSection>
    </Form>
  );
}
