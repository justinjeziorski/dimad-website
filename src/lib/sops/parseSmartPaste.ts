import { newSopId, type SopSection } from "@/lib/sops/types";

const URL_RE = /https?:\/\/[^\s)\]>"']+/gi;
const TIME_RE =
  /\b(?:([01]?\d|2[0-3]):([0-5]\d)|morning|afternoon|evening|night)\b/i;
const SECTION_RE = /^(?:#{1,3}\s+|section\s*:?\s*)(.+)$/i;
const HEADER_HINT_RE = /^([A-Z][\w &/-]{2,40}):?\s*$/;

function cleanUrl(raw: string) {
  return raw.replace(/[.,);]+$/g, "");
}

function isValidHttps(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

function stripBullet(line: string) {
  return line.replace(/^[-*•\d.)]+\s+/, "").trim();
}

/**
 * Deterministic "Smart Paste / AI Generate" parser:
 * - `# Section` or `SECTION:` or Title Case lines become section headers
 * - bullets / lines become items; URLs and times are extracted
 */
export function parseSmartPaste(raw: string): SopSection[] {
  const lines = String(raw || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const sections: SopSection[] = [];
  let current: SopSection | null = null;

  const ensureSection = (title = "General") => {
    if (!current) {
      current = {
        id: newSopId("sec"),
        title,
        order: sections.length,
        items: []
      };
      sections.push(current);
    }
    return current;
  };

  for (const line of lines) {
    const sectionMatch = line.match(SECTION_RE);
    if (sectionMatch) {
      current = {
        id: newSopId("sec"),
        title: sectionMatch[1].trim().replace(/:$/, ""),
        order: sections.length,
        items: []
      };
      sections.push(current);
      continue;
    }

    if (HEADER_HINT_RE.test(line) && !URL_RE.test(line) && line.length < 48) {
      current = {
        id: newSopId("sec"),
        title: line.replace(/:$/, "").trim(),
        order: sections.length,
        items: []
      };
      sections.push(current);
      continue;
    }

    const urls = [...line.matchAll(URL_RE)].map((m) => cleanUrl(m[0])).filter(isValidHttps);
    const timeMatch = line.match(TIME_RE);
    let label = stripBullet(line);
    for (const url of urls) label = label.replace(url, "").trim();
    if (timeMatch) {
      label = label.replace(timeMatch[0], "").trim();
    }
    label = label.replace(/^[-–—|:]+/, "").replace(/[-–—|:]+$/, "").trim();
    if (!label && urls[0]) label = "Open link";
    if (!label) continue;

    const section = ensureSection();
    section.items.push({
      id: newSopId("item"),
      label,
      url: urls[0],
      timeOfDay: timeMatch
        ? /^\d/.test(timeMatch[0])
          ? timeMatch[0]
          : timeMatch[0][0].toUpperCase() + timeMatch[0].slice(1).toLowerCase()
        : undefined,
      note: urls.length > 1 ? `Also: ${urls.slice(1).join(" · ")}` : undefined,
      completedToday: false
    });
  }

  if (!sections.length) {
    return [
      {
        id: newSopId("sec"),
        title: "General",
        order: 0,
        items: []
      }
    ];
  }

  return sections.map((section, index) => ({ ...section, order: index }));
}
