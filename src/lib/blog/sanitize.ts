const VOID_TAGS = new Set(["br", "img"]);
const TAG_MAP: Record<string, string> = {
  h1: "h2",
  b: "strong",
  i: "em",
  div: "p",
  section: "p",
  article: "p"
};
const ALLOWED_TAGS = new Set(["p", "h2", "h3", "strong", "em", "a", "ul", "ol", "li", "blockquote", "br", "img"]);

function escapeHtml(value: string) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeEntities(value: string) {
  return String(value)
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function attrValue(raw: string, name: string) {
  const re = new RegExp("\\b" + name + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i");
  const match = raw.match(re);
  if (!match) return "";
  return decodeEntities(match[2] || match[3] || match[4] || "").trim();
}

function safeHref(value: string) {
  const href = String(value || "").trim();
  if (!href) return "";
  if (href.startsWith("/") || href.startsWith("#")) return href;
  if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) return href;
  return "";
}

function safeSrc(value: string) {
  const src = String(value || "").trim();
  if (!src) return "";
  if (src.startsWith("/")) return src;
  if (/^https?:\/\//i.test(src)) return src;
  return "";
}

function citationMarkdownToHtml(text: string) {
  const source = String(text || "");
  const re = /\[([^\]]+)\]\(([^)]+)\)/g;
  let html = "";
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) {
    html += escapeHtml(source.slice(last, match.index));
    const href = safeHref(match[2]);
    html += href
      ? `<a href="${escapeHtml(href)}">${escapeHtml(match[1])}</a>`
      : escapeHtml(match[1]);
    last = match.index + match[0].length;
  }
  html += escapeHtml(source.slice(last));
  return html;
}

export function textToBlogHtml(text: string) {
  return String(text || "")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${citationMarkdownToHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

export function blocksToBlogHtml(body: unknown) {
  if (!Array.isArray(body)) return "";
  return body
    .map((block) => {
      if (block && typeof block === "object" && "text" in (block as Record<string, unknown>)) {
        const typed = block as { type?: string; text?: string };
        const inner = citationMarkdownToHtml(String(typed.text || ""));
        if (typed.type === "h2") return `<h2>${inner}</h2>`;
        if (typed.type === "h3") return `<h3>${inner}</h3>`;
        return `<p>${inner}</p>`;
      }
      return `<p>${citationMarkdownToHtml(String(block || ""))}</p>`;
    })
    .join("");
}

export function sanitizeBlogHtml(input: string) {
  const source = String(input || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  const tokens = source.split(/(<[^>]+>)/g);
  const open: string[] = [];
  let html = "";

  for (const token of tokens) {
    if (!token) continue;
    if (token[0] !== "<") {
      html += escapeHtml(decodeEntities(token));
      continue;
    }

    const closing = /^<\s*\//.test(token);
    const nameMatch = token.match(/^<\s*\/?\s*([a-z0-9]+)/i);
    if (!nameMatch) continue;
    const rawName = nameMatch[1].toLowerCase();
    const mapped = TAG_MAP[rawName] || rawName;

    if (!ALLOWED_TAGS.has(mapped) && rawName !== "span" && rawName !== "font") {
      continue;
    }
    if (rawName === "span" || rawName === "font") continue;

    if (closing) {
      const idx = open.lastIndexOf(mapped);
      if (idx === -1) continue;
      while (open.length > idx) {
        const tag = open.pop();
        if (tag) html += `</${tag}>`;
      }
      continue;
    }

    if (mapped === "br") {
      html += "<br>";
      continue;
    }

    if (mapped === "img") {
      const src = safeSrc(attrValue(token, "src"));
      if (!src) continue;
      const alt = escapeHtml(attrValue(token, "alt"));
      html += `<img src="${escapeHtml(src)}" alt="${alt}">`;
      continue;
    }

    if (mapped === "a") {
      const href = safeHref(attrValue(token, "href"));
      if (!href) continue;
      html += `<a href="${escapeHtml(href)}">`;
      open.push("a");
      continue;
    }

    html += `<${mapped}>`;
    if (!VOID_TAGS.has(mapped)) open.push(mapped);
  }

  while (open.length) {
    const tag = open.pop();
    if (tag) html += `</${tag}>`;
  }

  return promoteStrongHeadings(linkifyCitationsInHtml(html
    .replace(/<(p|h2|h3)>(?:\s|&nbsp;|<br\s*\/?>)*<\/\1>/gi, "")
    .trim()));
}

function linkifyCitationsInHtml(html: string) {
  return String(html || "").replace(/(^|>)([^<]*)/g, (_all, prefix: string, text: string) => {
    const linked = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label: string, rawHref: string) => {
      const href = safeHref(decodeEntities(rawHref));
      if (!href) return label;
      return `<a href="${escapeHtml(href)}">${label}</a>`;
    });
    return prefix + linked;
  });
}

function promoteStrongHeadings(html: string) {
  return String(html || "").replace(
    /<p>\s*<strong>([^<]{2,90})<\/strong>\s*<\/p>/gi,
    (match, text: string) => {
      const plain = decodeEntities(text).replace(/\s+/g, " ").trim();
      if (!plain || /[.!]$/.test(plain)) return match;
      return `<h2>${text}</h2>`;
    }
  );
}

export function htmlToPlainText(html: string) {
  return decodeEntities(String(html || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function slugifyBlogTitle(value: string) {
  return String(value || "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function estimateReadMinutes(htmlOrText: string) {
  const text = htmlToPlainText(htmlOrText)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_~`]/g, " ");
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200) || 1);
}
