"use client";

import { Document, HeadingLevel, Packer, Paragraph, TextRun, ExternalHyperlink } from "docx";
import { jsPDF } from "jspdf";
import { uploadToDimDrive } from "@/lib/dimdrive/store";
import { newWritingId, saveWriting } from "@/lib/writespace/writings";
import {
  collectSectionUrls,
  countCompletedToday,
  countSopItems,
  timeSortKey,
  type SopTemplate
} from "@/lib/sops/types";

function sortedSections(sop: SopTemplate) {
  return [...sop.sections]
    .sort((a, b) => a.order - b.order)
    .map((section) => ({
      ...section,
      items: [...section.items].sort((a, b) => timeSortKey(a.timeOfDay) - timeSortKey(b.timeOfDay))
    }));
}

export function sopToMarkdown(sop: SopTemplate) {
  const lines = [`# ${sop.title}`, "", `Cadence: ${sop.cadence}`, `Streak: ${sop.streakCount}`, ""];
  for (const section of sortedSections(sop)) {
    lines.push(`## ${section.title}`, "");
    for (const item of section.items) {
      const mark = item.completedToday ? "x" : " ";
      const time = item.timeOfDay ? ` _( ${item.timeOfDay} )_` : "";
      const link = item.url ? ` — [link](${item.url})` : "";
      const note = item.note ? `\n  - ${item.note}` : "";
      lines.push(`- [${mark}] ${item.label}${time}${link}${note}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export async function downloadSopPdf(sop: SopTemplate) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const margin = 48;
  let y = margin;
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - margin * 2;

  const ensureSpace = (need = 18) => {
    if (y + need > doc.internal.pageSize.getHeight() - margin) {
      doc.addPage();
      y = margin;
    }
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(sop.title, margin, y);
  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(
    `${sop.cadence} · ${countCompletedToday(sop)}/${countSopItems(sop)} complete · streak ${sop.streakCount}`,
    margin,
    y
  );
  y += 24;
  doc.setTextColor(20);

  for (const section of sortedSections(sop)) {
    ensureSpace(28);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(section.title, margin, y);
    y += 16;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);

    for (const item of section.items) {
      const prefix = item.completedToday ? "[x] " : "[ ] ";
      const time = item.timeOfDay ? `${item.timeOfDay} · ` : "";
      const body = `${prefix}${time}${item.label}`;
      const lines = doc.splitTextToSize(body, maxWidth);
      ensureSpace(lines.length * 12 + (item.url || item.note ? 14 : 4));
      doc.text(lines, margin, y);
      y += lines.length * 12;
      if (item.note) {
        doc.setTextColor(110);
        const noteLines = doc.splitTextToSize(item.note, maxWidth - 12);
        doc.text(noteLines, margin + 12, y);
        y += noteLines.length * 11;
        doc.setTextColor(20);
      }
      if (item.url) {
        doc.setTextColor(37, 99, 235);
        doc.textWithLink(item.url, margin + 12, y, { url: item.url });
        y += 12;
        doc.setTextColor(20);
      }
      y += 6;
    }
    y += 8;
  }

  doc.save(`${sop.title.replace(/[^\w\- ]+/g, "").trim() || "sop"}.pdf`);
}

export async function downloadSopDocx(sop: SopTemplate) {
  const children: Paragraph[] = [
    new Paragraph({
      text: sop.title,
      heading: HeadingLevel.TITLE
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${sop.cadence} · ${countCompletedToday(sop)}/${countSopItems(sop)} complete · streak ${sop.streakCount}`,
          italics: true,
          size: 20,
          color: "64748B"
        })
      ]
    })
  ];

  for (const section of sortedSections(sop)) {
    children.push(
      new Paragraph({
        text: section.title,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240 }
      })
    );
    for (const item of section.items) {
      const runs: (TextRun | ExternalHyperlink)[] = [
        new TextRun({
          text: `${item.completedToday ? "☑" : "☐"} ${item.timeOfDay ? `${item.timeOfDay} · ` : ""}${item.label}`,
          size: 22
        })
      ];
      if (item.url) {
        runs.push(new TextRun({ text: "  " }));
        runs.push(
          new ExternalHyperlink({
            children: [new TextRun({ text: "Open link", style: "Hyperlink", size: 20 })],
            link: item.url
          })
        );
      }
      children.push(new Paragraph({ children: runs }));
      if (item.note) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: item.note, italics: true, size: 18, color: "64748B" })]
          })
        );
      }
    }
  }

  const blob = await Packer.toBlob(
    new Document({
      sections: [{ children }]
    })
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${sop.title.replace(/[^\w\- ]+/g, "").trim() || "sop"}.docx`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function saveSopToWriteSpace(uid: string, sop: SopTemplate) {
  const md = sopToMarkdown(sop);
  const html = md
    .split("\n")
    .map((line) => {
      if (line.startsWith("# ")) return `<h1>${escapeHtml(line.slice(2))}</h1>`;
      if (line.startsWith("## ")) return `<h2>${escapeHtml(line.slice(3))}</h2>`;
      if (line.startsWith("- ")) return `<p>${escapeHtml(line)}</p>`;
      if (!line.trim()) return "";
      return `<p>${escapeHtml(line)}</p>`;
    })
    .join("\n");

  const now = Date.now();
  const id = newWritingId();
  await saveWriting(uid, {
    id,
    title: sop.title,
    subtitle: `SOP checklist · ${sop.cadence}`,
    mode: "word",
    contentHtml: html,
    contentJson: { kind: "sop", sopId: sop.id, markdown: md },
    wordCount: md.split(/\s+/).filter(Boolean).length,
    createdAt: now,
    updatedAt: now
  });

  // Also mirror into dashboard DIMDRIVE WriteSpace if available
  try {
    const drive = (window as Window & { DIMDRIVE?: { upsertWriteSpace?: (d: Record<string, unknown>) => unknown } })
      .DIMDRIVE;
    drive?.upsertWriteSpace?.({
      name: `${sop.title}.md`,
      title: sop.title,
      subtitle: `SOP · ${sop.cadence}`,
      bodyText: md,
      bodyHtml: html,
      layoutStyle: "word"
    });
  } catch {
    /* ignore */
  }

  return id;
}

export async function saveSopToDimDrive(uid: string, sop: SopTemplate) {
  const md = sopToMarkdown(sop);
  const file = new File([md], `${sop.title.replace(/[^\w\- ]+/g, "").trim() || "sop"}.md`, {
    type: "text/markdown"
  });
  return uploadToDimDrive(uid, file, "SOPs");
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function openAllSectionLinks(sop: SopTemplate, sectionId: string) {
  const section = sop.sections.find((row) => row.id === sectionId);
  if (!section) return;
  for (const url of collectSectionUrls(section)) {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
