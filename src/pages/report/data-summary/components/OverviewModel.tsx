import React, { useMemo, useState } from "react";
import { CopyOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, message, Modal, Spin } from "antd";
import { FileText } from "lucide-react";
import { fetchSummaryOverview } from "../../api";
import { fmt, numberValue } from "../model";
import { useSelector, useSettingsStore } from "@/stores";

import { t } from "@/locales";
import type { SummaryOverview } from "@/pages/report/type";

const OverviewModel: React.FC<{ chartDate: string }> = ({ chartDate }) => {
  const { poolType } = useSettingsStore(useSelector(["poolType"]));
  const [open, setOpen] = useState(false);
  const {
    data: overview,
    isFetching: loading,
    isError,
  } = useQuery<SummaryOverview | null>({
    queryKey: ["data-summary", "brief", chartDate, poolType],
    queryFn: async () => (await fetchSummaryOverview(chartDate, poolType)).data ?? null,
    enabled: open,
  });

  const summaryText = useMemo(() => {
    if (isError) return t("加载数据失败，请稍后重试");
    if (!overview) return loading ? "" : t("暂无数据");
    const p = (n: number) => {
      const value = numberValue(n);
      if (value === null) return { sign: "", abs: "—" };
      return { sign: value >= 0 ? t("上升") : t("下降"), abs: fmt(Math.abs(value)) };
    };
    const fmtEH = (n: number) => fmt(n, 2, " EH/s");
    const fmtPercent = (n: number) => fmt(n, 2, "%");
    const priceDiff = p(overview.btcPriceDiff);
    const netHashDiff = p(overview.networkHashRateDiff);
    const shareDiff = p(overview.hashMarketShareDiff);

    const lines: string[] = [];
    lines.push(t("1.市场行情"));
    lines.push(
      t("今日市价{{value}}$，相比昨日同期{{sign}}{{abs}}%；", {
        value: fmt(overview.btcPrice, 0),
        sign: priceDiff.sign,
        abs: priceDiff.abs,
      }),
    );
    lines.push(
      t("全网算力{{value}}，环比{{sign}}{{abs}}%；市场份额{{value2}}，环比{{sign2}}{{abs2}}%；", {
        value: fmtEH(overview.networkHashRate),
        sign: netHashDiff.sign,
        abs: netHashDiff.abs,
        value2: fmtPercent(overview.hashMarketShare),
        sign2: shareDiff.sign,
        abs2: shareDiff.abs,
      }),
    );
    lines.push(" ");
    lines.push(
      t("2.昨日有效算力") +
        `${fmtEH(overview.hashRate)},` +
        t("算力有效率{{value}},", { value: fmtPercent(overview.hashEfficiency) }) +
        t("新增故障率{{value}},", { value: fmtPercent(overview.newFailureRate) }) +
        t("总故障率{{value}};", { value: fmtPercent(overview.failureRate) }),
    );
    lines.push(" ");
    lines.push(
      t(
        "3.昨日产出{{value}}枚，价值{{value2}}$；MTD产出{{value3}}枚，MTD产出价值{{value4}}$，累计产出{{value5}}枚，累计产出价值{{value6}}$；",
        {
          value: fmt(overview.btcOutput, 2),
          value2: fmt(overview.usdOutput, 0),
          value3: fmt(overview.mtdBtcOutput, 2),
          value4: fmt(overview.mtdUsdOutput, 0),
          value5: fmt(overview.cumulativeBtcOutput, 2),
          value6: fmt(overview.cumulativeUsdOutput, 0),
        },
      ),
    );
    lines.push(" ");
    lines.push(
      t("4. 共计影响日算力") +
        t("{{value}}E，影响日产出{{value2}}枚", {
          value: fmt(overview.powerImpact, 2),
          value2: fmt(overview.outputImpact, 4),
        }),
    );
    return lines.join("\n");
  }, [overview, loading, isError]);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(summaryText);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = summaryText;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      message.success(t("已复制到剪贴板"));
    } catch {
      message.error(t("复制失败，请手动选择后复制"));
    }
  };

  return (
    <>
      <Button icon={<FileText />} onClick={() => setOpen(true)}>
        {t("文字简报")}
      </Button>
      <Modal
        title={
          <div className="flex items-center gap-3">
            <span>
              {t("文字简报")} · {poolType} · {chartDate}
            </span>
            <Button
              type="link"
              icon={<CopyOutlined />}
              disabled={loading || isError || !overview}
              onClick={handleCopy}
            >
              {t("复制")}
            </Button>
          </div>
        }
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        width={720}
      >
        <Spin spinning={loading}>
          <div className="space-y-2 whitespace-pre-wrap text-sm leading-6">{summaryText}</div>
        </Spin>
      </Modal>
    </>
  );
};

export default OverviewModel;
