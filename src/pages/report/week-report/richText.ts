import createDOMPurify, { type Config } from "dompurify";
import { externalUrl } from "../../../utils/externalUrl.ts";

// Keep the hooks private to weekly reports.
const purifier = createDOMPurify(window);
// These historical block elements need explicit boundaries in Quill and Excel.
const legacyBlocks = [
  "center",
  "figure",
  "figcaption",
  "header",
  "footer",
  "aside",
  "main",
  "dl",
  "dt",
  "dd",
];
const rules = {
  // Let DOMPurify unwrap presentation-only tags while retaining its built-in forbidden subtrees.
  KEEP_CONTENT: true,
  ALLOWED_TAGS: [
    "#text",
    ...legacyBlocks,
    "section",
    "article",
    "mark",
    "small",
    "del",
    "strike",
    "font",
    "h4",
    "h5",
    "h6",
    "p",
    "br",
    "div",
    "span",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "a",
    "ul",
    "ol",
    "li",
    "blockquote",
    "code",
    "pre",
    "h1",
    "h2",
    "h3",
    "img",
    "video",
    "sub",
    "sup",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
  ],
  ALLOWED_ATTR: [
    "class",
    "style",
    "href",
    "target",
    "align",
    "src",
    "alt",
    "title",
    "width",
    "height",
    "controls",
  ],
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
} satisfies Config;
const tags = new Set(rules.ALLOWED_TAGS);

function formatStyle(style: string) {
  return style
    .split(";")
    .map((s) => s.trim())
    .filter(
      (s) =>
        /^(?:color|background-color):\s*(?:#[\da-f]{3,8}|[a-z]+|rgba?\([\d.,%\s]+\))$/i.test(s) ||
        /^text-align:\s*(?:left|right|center|justify)$/i.test(s) ||
        /^(?:font-size|line-height):\s*\d+(?:\.\d+)?(?:px|em|rem|%)?$/i.test(s),
    )
    .join("; ");
}

function allowedResource(value: string, tag: string, attr: string) {
  if (externalUrl(value) || /^\/(?![\\/])/.test(value)) return true;
  if (attr === "href" && tag === "a") return /^(?:mailto:|tel:|#)/i.test(value);
  return (
    tag === "img" &&
    attr === "src" &&
    /^data:image\/(?:png|jpeg|gif|webp|bmp);base64,[\da-z+/]+=*$/i.test(value)
  );
}

// Form controls and embedded documents are not report text. Drop their entire
// contents without replacing DOMPurify's own list of forbidden subtrees.
const discardContents = new Set([
  "form",
  "button",
  "input",
  "textarea",
  "select",
  "option",
  "object",
  "embed",
  "applet",
  "iframe",
  "script",
  "style",
  "template",
  "svg",
  "math",
  "noscript",
]);
purifier.addHook("uponSanitizeElement", (node, { tagName }) => {
  if (discardContents.has(tagName)) node.textContent = "";
});

purifier.addHook("uponSanitizeAttribute", (node, data) => {
  const { attrName, attrValue } = data;
  if (attrName === "style") data.attrValue = formatStyle(attrValue);
  if (attrName === "class") {
    data.attrValue = attrValue
      .split(/\s+/)
      .filter((c) =>
        /^ql-(?:align-(?:center|right|justify)|indent-[1-8]|direction-rtl|size-(?:small|large|huge)|syntax|video)$/.test(
          c,
        ),
      )
      .join(" ");
  }
  if (attrName === "style" || attrName === "class") data.keepAttr = !!data.attrValue;
  if (attrName === "target") data.keepAttr = attrValue === "_blank";
  if (attrName === "href" || attrName === "src") {
    data.keepAttr = allowedResource(attrValue.trim(), node.nodeName.toLowerCase(), attrName);
  }
});

purifier.addHook("afterSanitizeAttributes", (node) => {
  if (node.nodeName === "A" && node.getAttribute("target") === "_blank") {
    node.setAttribute("rel", "noopener noreferrer");
  }
});

// Legacy rows can contain a whole encoded HTML document. Do not re-decode literal
// text inside normal Quill markup, or a later edit will change what the user typed.
function storedMarkup(value: string) {
  if (value.includes("<") || !value.includes("&")) return value;
  const decoder = document.createElement("textarea");
  // eslint-disable-next-line no-restricted-syntax -- no literal '<' reaches this decoder
  decoder.innerHTML = value;
  // Avoid interpreting a literal escaped identifier such as &lt;ID&gt; as an empty element.
  const decoded = decoder.value;
  return /<\/[a-z][\w:-]*\s*>|<(?:br|hr|img)\b/i.test(decoded) ? decoded : value;
}

function reportFragment(html: string) {
  const fragment = purifier.sanitize(html, { ...rules, RETURN_DOM_FRAGMENT: true });
  // Preserve the layout of old block elements, and unwrap any remaining unknown
  // presentation wrappers. Only the final, strict sanitization may reach the UI.
  for (const node of fragment.querySelectorAll("*")) {
    const tag = node.localName;
    if (tag === "img" && !node.getAttribute("alt") && node.getAttribute("title")) {
      // Quill retains alt text, but drops title when the image is edited.
      node.setAttribute("alt", node.getAttribute("title")!);
    }
    if (legacyBlocks.includes(tag)) {
      const block = fragment.ownerDocument.createElement("div");
      const style = node.getAttribute("style");
      if (style) block.setAttribute("style", style);
      if (tag === "center") {
        block.className = "ql-align-center";
        block.style.textAlign = "center";
      } else if (node.className) block.className = node.className;
      while (node.firstChild) block.appendChild(node.firstChild);
      node.replaceWith(block);
    } else if (!tags.has(tag)) {
      if (discardContents.has(tag)) node.remove();
      else node.replaceWith(...node.childNodes);
    }
  }
  return purifier.sanitize(fragment, { ...rules, KEEP_CONTENT: false, RETURN_DOM_FRAGMENT: true });
}

function serialize(fragment: DocumentFragment) {
  const container = fragment.ownerDocument.createElement("div");
  container.append(fragment);
  return container.innerHTML;
}

export function cleanEditorHtml(html?: string) {
  return html ? serialize(reportFragment(html)) : "";
}

function storedHtml(html: string) {
  const value = storedMarkup(html);
  return /<\/?[a-z][^>]*>/i.test(value) ? value : value.replace(/\r\n?|\n/g, "<br>");
}

export function readReportHtml(html?: string) {
  return cleanEditorHtml(storedHtml(html || ""));
}

export function reportText(html?: string) {
  if (!html) return "";
  const content = reportFragment(storedHtml(html));
  const parts: string[] = [];
  function line() {
    if (parts.length && !parts[parts.length - 1]?.endsWith("\n")) parts.push("\n");
  }
  function visit(node: Node) {
    if (node.nodeType === window.Node.TEXT_NODE) {
      if (node.textContent) parts.push(node.textContent);
      return;
    }
    const tag = node.nodeName.toLowerCase();
    if (tag === "br") {
      parts.push("\n");
      return;
    }
    if (tag === "img") {
      const image = node as Element;
      const label = image.getAttribute("alt") || (image.getAttribute("src") ? "[图片]" : "");
      if (label) {
        line();
        parts.push(label);
        line();
      }
      return;
    }
    const block = /^(p|div|li|h[1-6]|blockquote|pre|section|article|tr|table)$/.test(tag);
    if (block) line();
    node.childNodes.forEach(visit);
    if (block) line();
    if ((tag === "td" || tag === "th") && (node as Element).nextElementSibling) parts.push("\t");
  }
  visit(content);
  return parts.join("").trim();
}
