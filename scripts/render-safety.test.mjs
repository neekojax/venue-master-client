import assert from "node:assert/strict";
import test, { after } from "node:test";
import { Window } from "happy-dom";

import { validLink } from "../src/pages/venue/venue-setting/sheetConfig.ts";
import { externalUrl } from "../src/utils/externalUrl.ts";

const browser = new Window({
  settings: {
    disableJavaScriptEvaluation: true,
    disableCSSFileLoading: true,
    disableJavaScriptFileLoading: true,
  },
});
globalThis.window = browser;
globalThis.document = browser.document;
after(() => {
  browser.close();
  delete globalThis.window;
  delete globalThis.document;
});
const { cleanEditorHtml, readReportHtml, reportText } = await import(
  "../src/pages/report/week-report/richText.ts"
);

test("周报旧格式只解码一次，导出保留换行", () => {
  const encoded = "&lt;p&gt;场地 A&lt;br&gt;跟进&lt;/p&gt;";
  assert.equal(readReportHtml(encoded), "<p>场地 A<br>跟进</p>");
  assert.equal(reportText(encoded), "场地 A\n跟进");
  assert.equal(reportText("<p>&lt;备注&gt; &amp; 进度</p>"), "<备注> & 进度");
  assert.equal(readReportHtml(undefined), "");
});

test("编辑和展示保留周报排版、图片及普通超链接", () => {
  const html =
    '<p class="ql-align-center" style="color: red; background-color: rgb(0, 0, 0)"><strong>备注</strong></p>' +
    '<a href="https://example.org/detail" target="_blank">详情</a><img src="data:image/png;base64,AAAA">';
  const safe = readReportHtml(html);
  assert.equal(cleanEditorHtml(safe), safe);
  for (const text of [
    "ql-align-center",
    "color: red",
    "background-color: rgb",
    "<strong>备注</strong>",
    "https://example.org/detail",
    "noopener noreferrer",
    "data:image/png;base64,AAAA",
  ]) {
    assert.ok(safe.includes(text), text);
  }
});

test("富文本只保留支持的标签、属性、样式和资源类型", () => {
  const input =
    '<p class="overlay ql-align-right" style="position:fixed; color: #123" data-private="x" onclick="unused">说明</p>' +
    '<a href="file:///note">文字</a><img src="data:text/plain,hello"><form><input></form>';
  for (const clean of [readReportHtml, cleanEditorHtml]) {
    const result = clean(input);
    assert.doesNotMatch(result, /overlay|position|data-private|onclick|file:|data:text|<form|<input/);
    assert.match(result, /ql-align-right/);
    assert.match(result, /说明/);
  }
  assert.equal(reportText(input), "说明\n文字");
});

test("外链保留矿池查询参数，拒绝非网页协议、相对地址和内嵌凭证", () => {
  const pool = "https://example.org/watch?a=123%2Ffoo&b=bar#miner";
  assert.equal(externalUrl(pool), pool);
  assert.equal(externalUrl(" http://localhost:5173/ "), "http://localhost:5173/");
  for (const invalid of [
    "",
    null,
    "//example.org",
    "file:///note",
    "data:text/plain,test",
    "https://id@example.org",
    "https://a\nb.org",
    "https://",
  ]) {
    assert.equal(externalUrl(invalid), undefined);
  }
  assert.ok(validLink.test("https://docs.google.com/spreadsheets/d/Example_123/edit#gid=0"));
  assert.ok(!validLink.test("https://example.org/spreadsheets/d/Example_123/edit"));
});

test("历史周报保留旧居中段落、图片说明和嵌套排版内的文字", () => {
  const html =
    "<center>现场检修</center><p>预计明天恢复</p>" +
    '<figure><img alt="现场照片" src="data:image/png;base64,AAAA"><figcaption><strong>检修记录</strong></figcaption></figure>' +
    "<legacy-note><custom-wrapper><em>已回访</em></custom-wrapper></legacy-note>";
  const encoded = html.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  for (const source of [html, encoded]) {
    const display = readReportHtml(source);
    assert.doesNotMatch(display, /<(?:center|figure|figcaption|legacy-note|custom-wrapper)\b/i);
    assert.match(display, /ql-align-center/);
    assert.match(display, /<strong>检修记录<\/strong>/);
    assert.match(display, /data:image\/png;base64,AAAA/);
    const saved = cleanEditorHtml(display);
    const edited = cleanEditorHtml(saved + "<p>已复核</p>");
    const text = "现场检修\n预计明天恢复\n现场照片\n检修记录\n已回访";
    for (const value of [source, display, saved, readReportHtml(saved)])
      assert.equal(reportText(value), text);
    assert.equal(reportText(edited), text + "\n已复核");
  }
});

test("周报导出保留段落、表格行列、纯文本换行和转义标识", () => {
  const html =
    "<h3>故障明细</h3><table><tr><th>状态</th><th>台数</th></tr>" +
    "<tr><td>待修</td><td>5 台</td></tr></table><p>复核<br>通过</p>";
  const expected = "故障明细\n状态\t台数\n待修\t5 台\n复核\n通过";
  assert.equal(reportText(html), expected);
  assert.equal(reportText(cleanEditorHtml(readReportHtml(html))), expected);
  assert.equal(reportText(readReportHtml("设备 &lt;ID&gt;\r\n计划恢复")), "设备 <ID>\n计划恢复");
  assert.equal(reportText("<p>第一行</p><p><br></p><p>第三行</p>"), "第一行\n\n第三行");
});

test("旧排版中普通文字可保留，禁止的嵌入内容和属性在各环节均被清理", () => {
  const html =
    '<center>检修<script type="text/plain">移除脚本</script></center>' +
    '<figure><style>移除样式</style><figcaption onclick="unused" style="position:fixed">说明</figcaption></figure>' +
    '<legacy-note><form><button>移除表单</button></form><a href="file:///note" data-key="private">进度</a></legacy-note>' +
    "<iframe>移除嵌入</iframe><object>移除对象</object>";
  for (const source of [html, html.replaceAll("<", "&lt;").replaceAll(">", "&gt;")]) {
    const display = readReportHtml(source);
    for (const value of [display, cleanEditorHtml(display), readReportHtml(cleanEditorHtml(display))]) {
      assert.doesNotMatch(
        value,
        /移除|unused|onclick|position|file:|private|<(?:form|button|script|iframe|object|style)\b/i,
      );
      assert.equal(reportText(value), "检修\n说明\n进度");
    }
    assert.equal(reportText(source), "检修\n说明\n进度");
  }
});

test("只有图片的备注也保留可读标记，导出不包含图片地址或编码", () => {
  const picture = '<img src="data:image/png;base64,AAAA">';
  assert.equal(reportText(picture), "[图片]");
  const captioned = readReportHtml('<img title="维修照片" src="data:image/png;base64,AAAA">');
  assert.match(captioned, /alt="维修照片"/);
  assert.equal(reportText(cleanEditorHtml(captioned)), "维修照片");
});
