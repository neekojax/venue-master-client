import { Tooltip } from "antd";
import { readReportHtml } from "../richText";

export default function ReportRichText({ value }: { value?: string }) {
  const safe = readReportHtml(value);
  if (!safe) return <span>-</span>;
  const content = (
    <div
      className="text-[12px] content-html"
      style={{
        display: "inline-block",
        width: 200,
        whiteSpace: "normal",
        overflowWrap: "anywhere",
        wordBreak: "break-word",
        verticalAlign: "middle",
        textAlign: "left",
      }}
      // eslint-disable-next-line no-restricted-syntax -- the only HTML sink, sanitized by readReportHtml
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  );
  return (
    <Tooltip title={content} placement="top">
      {content}
    </Tooltip>
  );
}
