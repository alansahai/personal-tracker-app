import { HeatmapThemeId, MeetingNote } from "@/types/tracker";
import { formatDisplayDate } from "./dates";
import { formatMeetingTimeRange } from "./meetings";

export interface MeetingExportPalette {
  mode: "dark" | "light";
  canvasBg: string;
  surfaceBg: string;
  subtleBg: string;
  border: string;
  borderMuted: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  accentText: string;
  amberText: string;
  amberSoft: string;
  skyText: string;
  skySoft: string;
}

export interface MeetingExportOptions {
  themeMode: "dark" | "light";
  accentTheme: HeatmapThemeId;
  categoryName: string;
  ownerDisplayName: string;
  ownerHandle: string;
  headerBadgeText: string;
  showAttendees: boolean;
  showAgenda: boolean;
  showMinutes: boolean;
  showTags: boolean;
  showFooter: boolean;
}

export interface PdfJpegPage {
  bytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

export function resolveExportPalette(
  mode: "dark" | "light",
  accentTheme: HeatmapThemeId
): MeetingExportPalette {
  const isDark = mode === "dark";
  let accent = isDark ? "#39d353" : "#1a7f37";
  let accentSoft = isDark ? "rgba(57, 211, 83, 0.14)" : "rgba(26, 127, 55, 0.10)";
  let accentBorder = isDark ? "rgba(57, 211, 83, 0.42)" : "rgba(26, 127, 55, 0.35)";
  let accentText = isDark ? "#3fb950" : "#116329";

  if (accentTheme === "ocean-blue") {
    accent = isDark ? "#58a6ff" : "#0969da";
    accentSoft = isDark ? "rgba(88, 166, 255, 0.14)" : "rgba(9, 105, 218, 0.10)";
    accentBorder = isDark ? "rgba(88, 166, 255, 0.42)" : "rgba(9, 105, 218, 0.35)";
    accentText = isDark ? "#58a6ff" : "#0969da";
  } else if (accentTheme === "amber-fire") {
    accent = isDark ? "#fbbf24" : "#bc4c00";
    accentSoft = isDark ? "rgba(251, 191, 36, 0.15)" : "rgba(188, 76, 0, 0.10)";
    accentBorder = isDark ? "rgba(251, 191, 36, 0.42)" : "rgba(188, 76, 0, 0.35)";
    accentText = isDark ? "#fbbf24" : "#9a6700";
  }

  return {
    mode,
    canvasBg: isDark ? "#0d1117" : "#f6f8fa",
    surfaceBg: isDark ? "#161b22" : "#ffffff",
    subtleBg: isDark ? "#21262d" : "#eaeef2",
    border: isDark ? "#30363d" : "#d0d7de",
    borderMuted: isDark ? "#21262d" : "#e5e9f0",
    textPrimary: isDark ? "#e6edf3" : "#1f2328",
    textSecondary: isDark ? "#8b949e" : "#57606a",
    accent,
    accentSoft,
    accentBorder,
    accentText,
    amberText: isDark ? "#fbbf24" : "#9a6700",
    amberSoft: isDark ? "rgba(251, 191, 36, 0.14)" : "rgba(154, 103, 0, 0.10)",
    skyText: isDark ? "#58a6ff" : "#0969da",
    skySoft: isDark ? "rgba(88, 166, 255, 0.14)" : "rgba(9, 105, 218, 0.10)",
  };
}

/**
 * Deterministic word/token text wrapper supporting hard newlines and very long tokens.
 */
export function wrapTextLines(
  measureWidth: (s: string) => number,
  text: string,
  maxWidth: number
): string[] {
  const safeMax = Math.max(40, maxWidth);
  const paragraphs = (text || "").replace(/\r\n/g, "\n").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmedRight = para.replace(/\s+$/g, "");
    if (!trimmedRight.trim()) {
      lines.push("");
      continue;
    }

    // Preserve bullet/indent prefix cleanly if present
    const bulletMatch = /^(\s*(?:[-*]|\d+\.)\s+)(.*)$/.exec(trimmedRight);
    const words = trimmedRight.trim().split(/\s+/);
    let current = "";

    const flush = () => {
      if (current) {
        lines.push(current);
        current = "";
      }
    };

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const prefix =
        i > 0 && current === "" && bulletMatch ? "  " : "";
      const candidate = current ? `${current} ${word}` : `${prefix}${word}`;

      if (measureWidth(candidate) <= safeMax) {
        current = candidate;
      } else {
        if (current) {
          flush();
          const fresh = bulletMatch ? `  ${word}` : word;
          if (measureWidth(fresh) <= safeMax) {
            current = fresh;
            continue;
          }
        }
        // Split over-long unbroken token (e.g. URLs) cleanly
        let slice = "";
        for (const ch of word) {
          if (measureWidth(slice + ch) > safeMax && slice.length > 0) {
            lines.push(slice);
            slice = ch;
          } else {
            slice += ch;
          }
        }
        current = slice;
      }
    }
    flush();
  }

  return lines.length > 0 ? lines : [""];
}

export function sanitizeFilenamePart(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "meeting-notes"
  );
}

/**
 * Pure TypeScript multi-page PDF 1.4 binary writer embedding pre-encoded JPEG
 * page images (DCTDecode) onto A4 pages (595.28 x 841.89 pt) with exact xref offsets.
 */
export function buildPdfFromJpegPages(pages: PdfJpegPage[]): Uint8Array {
  if (pages.length === 0) {
    throw new Error("At least one page is required to build a PDF.");
  }

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // index 0 is unused free object
  let bytePos = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    bytePos += bytes.byteLength;
  };
  const pushStr = (str: string) => pushBytes(encoder.encode(str));

  // Object allocation:
  // 1: Catalog
  // 2: Pages
  // For page i (0..N-1):
  //   pageObjId = 3 + i * 3
  //   contentObjId = 3 + i * 3 + 1
  //   imageObjId = 3 + i * 3 + 2
  const pageIds = pages.map((_, i) => 3 + i * 3);

  pushStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

  const startObj = (id: number) => {
    offsets[id] = bytePos;
    pushStr(`${id} 0 obj\n`);
  };
  const endObj = () => pushStr("\nendobj\n");

  // 1: Catalog
  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>");
  endObj();

  // 2: Pages
  startObj(2);
  pushStr(
    `<< /Type /Pages /Count ${pages.length} /Kids [${pageIds
      .map((id) => `${id} 0 R`)
      .join(" ")}] >>`
  );
  endObj();

  const a4WidthPt = 595.28;
  const a4HeightPt = 841.89;

  pages.forEach((page, i) => {
    const pageId = 3 + i * 3;
    const contentId = pageId + 1;
    const imgId = pageId + 2;

    const scale = Math.min(
      a4WidthPt / Math.max(1, page.widthPx),
      a4HeightPt / Math.max(1, page.heightPx)
    );
    const drawW = (page.widthPx * scale).toFixed(2);
    const drawH = (page.heightPx * scale).toFixed(2);
    const offsetX = ((a4WidthPt - page.widthPx * scale) / 2).toFixed(2);
    const offsetY = (a4HeightPt - page.heightPx * scale).toFixed(2);
    const contentStream = `q\n${drawW} 0 0 ${drawH} ${offsetX} ${offsetY} cm\n/Im${i} Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);

    startObj(pageId);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${a4WidthPt} ${a4HeightPt}] /Resources << /XObject << /Im${i} ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    endObj();

    startObj(contentId);
    pushStr(`<< /Length ${contentBytes.byteLength} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr("\nendstream");
    endObj();

    startObj(imgId);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${page.widthPx} /Height ${page.heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.byteLength} >>\nstream\n`
    );
    pushBytes(page.bytes);
    pushStr("\nendstream");
    endObj();
  });

  const xrefOffset = bytePos;
  const totalObjects = 2 + pages.length * 3;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let id = 1; id <= totalObjects; id++) {
    const off = String(offsets[id] ?? 0).padStart(10, "0");
    pushStr(`${off} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const out = new Uint8Array(bytePos);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return out;
}

// ============================================================================
// High-DPI Canvas Renderer matching Alan's App UI (Image .png & A4 PDF pages)
// ============================================================================

const CARD_OUTER_W = 1080;
const OUTER_PAD = 36;
const CARD_PAD_X = 36;
const CONTENT_W = CARD_OUTER_W - CARD_PAD_X * 2;
const FONT_SANS =
  '"Inter", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO =
  '"JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

type RenderBlock =
  | { type: "spacer"; height: number }
  | { type: "divider"; yPad?: number }
  | { type: "sectionHeader"; label: string }
  | { type: "chips"; items: string[]; tone?: "neutral" | "accent" | "sky" | "amber" }
  | { type: "textLine"; text: string; font: string; color: string; lineHeight: number; indentX?: number }
  | { type: "decisionItem"; text: string; lines: string[] }
  | {
      type: "actionItem";
      completed: boolean;
      textLines: string[];
      metaText: string;
    };

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  opts: {
    bg: string;
    border: string;
    color: string;
    font: string;
    height?: number;
    padX?: number;
  }
): { w: number; h: number } {
  const h = opts.height ?? 28;
  const padX = opts.padX ?? 12;
  ctx.font = opts.font;
  const tw = ctx.measureText(text).width;
  const w = Math.ceil(tw + padX * 2);

  roundedRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = opts.bg;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = opts.border;
  ctx.stroke();

  ctx.fillStyle = opts.color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padX, y + h / 2 + 0.5);
  return { w, h };
}

function drawAppEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  palette: MeetingExportPalette
) {
  roundedRectPath(ctx, x, y, size, size, 12);
  ctx.fillStyle = palette.accentSoft;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.accentBorder;
  ctx.stroke();

  // Crisp 2x2 contribution-square mark inside emblem (matches GitHub tracker aesthetic)
  const gap = 3;
  const cell = Math.floor((size - 18 - gap) / 2);
  const ox = x + 9;
  const oy = y + 9;
  const fills = [palette.subtleBg, palette.accentBorder, palette.accent, palette.accentText];
  let idx = 0;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      roundedRectPath(
        ctx,
        ox + c * (cell + gap),
        oy + r * (cell + gap),
        cell,
        cell,
        3
      );
      ctx.fillStyle = fills[idx++];
      ctx.fill();
    }
  }
}

function buildBodyBlocks(
  ctx: CanvasRenderingContext2D,
  meeting: MeetingNote,
  opts: MeetingExportOptions,
  palette: MeetingExportPalette
): RenderBlock[] {
  const blocks: RenderBlock[] = [];
  const measure = (font: string) => (s: string) => {
    ctx.font = font;
    return ctx.measureText(s).width;
  };

  if (opts.showAttendees && meeting.attendees.length > 0) {
    blocks.push({ type: "sectionHeader", label: `ATTENDEES (${meeting.attendees.length})` });
    blocks.push({ type: "chips", items: meeting.attendees, tone: "neutral" });
    blocks.push({ type: "spacer", height: 14 });
  }

  if (opts.showAgenda && meeting.agenda.trim()) {
    blocks.push({ type: "sectionHeader", label: "AGENDA" });
    const font = `16px ${FONT_SANS}`;
    const lines = wrapTextLines(measure(font), meeting.agenda.trim(), CONTENT_W - 24);
    for (const ln of lines) {
      blocks.push({
        type: "textLine",
        text: ln,
        font,
        color: ln ? palette.textPrimary : palette.textSecondary,
        lineHeight: ln ? 25 : 10,
        indentX: 14,
      });
    }
    blocks.push({ type: "spacer", height: 16 });
  }

  if (opts.showMinutes && meeting.minutes.trim()) {
    blocks.push({ type: "sectionHeader", label: "DISCUSSION & MINUTES OF MEETING" });
    const font = `16px ${FONT_SANS}`;
    const lines = wrapTextLines(measure(font), meeting.minutes.trim(), CONTENT_W - 8);
    for (const ln of lines) {
      blocks.push({
        type: "textLine",
        text: ln,
        font,
        color: palette.textPrimary,
        lineHeight: ln ? 26 : 12,
        indentX: 0,
      });
    }
    blocks.push({ type: "spacer", height: 16 });
  }

  if (meeting.decisions.length > 0) {
    blocks.push({ type: "sectionHeader", label: `KEY DECISIONS (${meeting.decisions.length})` });
    const font = `600 16px ${FONT_SANS}`;
    for (const d of meeting.decisions) {
      const lines = wrapTextLines(measure(font), d, CONTENT_W - 44);
      blocks.push({ type: "decisionItem", text: d, lines });
    }
    blocks.push({ type: "spacer", height: 14 });
  }

  if (meeting.actionItems.length > 0) {
    blocks.push({
      type: "sectionHeader",
      label: `ACTION ITEMS (${meeting.actionItems.filter((a) => a.completed).length}/${
        meeting.actionItems.length
      } DONE)`,
    });
    const font = `500 16px ${FONT_SANS}`;
    for (const item of meeting.actionItems) {
      const lines = wrapTextLines(measure(font), item.text, CONTENT_W - 44);
      const meta = [
        item.assignee ? `Owner: ${item.assignee}` : "",
        item.dueDate ? `Due ${item.dueDate}` : "",
      ]
        .filter(Boolean)
        .join("  ·  ");
      blocks.push({
        type: "actionItem",
        completed: item.completed,
        textLines: lines,
        metaText: meta,
      });
    }
    blocks.push({ type: "spacer", height: 10 });
  }

  if (opts.showTags && meeting.tags.length > 0) {
    blocks.push({ type: "sectionHeader", label: "TAGS" });
    blocks.push({
      type: "chips",
      items: meeting.tags.map((t) => `#${t}`),
      tone: "sky",
    });
    blocks.push({ type: "spacer", height: 8 });
  }

  if (blocks.length === 0) {
    blocks.push({
      type: "textLine",
      text: "No sections enabled or recorded for this meeting.",
      font: `italic 15px ${FONT_SANS}`,
      color: palette.textSecondary,
      lineHeight: 24,
    });
  }

  return blocks;
}

function measureChipsHeight(
  ctx: CanvasRenderingContext2D,
  items: string[],
  maxWidth: number
): number {
  ctx.font = `500 13px ${FONT_SANS}`;
  let x = 0;
  let rows = 1;
  const chipH = 26;
  const gap = 8;
  for (const label of items) {
    const w = Math.ceil(ctx.measureText(label).width + 22);
    if (x > 0 && x + w > maxWidth) {
      rows++;
      x = 0;
    }
    x += w + gap;
  }
  return rows * chipH + (rows - 1) * gap + 4;
}

function measureBlockHeight(
  ctx: CanvasRenderingContext2D,
  block: RenderBlock
): number {
  switch (block.type) {
    case "spacer":
      return block.height;
    case "divider":
      return (block.yPad ?? 10) * 2 + 1;
    case "sectionHeader":
      return 28;
    case "chips":
      return measureChipsHeight(ctx, block.items, CONTENT_W);
    case "textLine":
      return block.lineHeight;
    case "decisionItem":
      return block.lines.length * 24 + 14;
    case "actionItem":
      return block.textLines.length * 24 + (block.metaText ? 22 : 0) + 14;
  }
}

function drawBlock(
  ctx: CanvasRenderingContext2D,
  block: RenderBlock,
  x: number,
  y: number,
  palette: MeetingExportPalette
): number {
  const h = measureBlockHeight(ctx, block);

  switch (block.type) {
    case "spacer":
      return y + h;
    case "divider": {
      const ly = y + (block.yPad ?? 10);
      ctx.strokeStyle = palette.borderMuted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, ly);
      ctx.lineTo(x + CONTENT_W, ly);
      ctx.stroke();
      return y + h;
    }
    case "sectionHeader": {
      ctx.font = `700 12px ${FONT_MONO}`;
      ctx.fillStyle = palette.accentText;
      ctx.textBaseline = "top";
      ctx.fillText(block.label, x, y + 6);
      return y + h;
    }
    case "chips": {
      let cx = x;
      let cy = y;
      const chipH = 26;
      const gap = 8;
      const font = `500 13px ${FONT_SANS}`;
      const bg =
        block.tone === "sky"
          ? palette.skySoft
          : block.tone === "accent"
          ? palette.accentSoft
          : palette.subtleBg;
      const border =
        block.tone === "sky"
          ? palette.border
          : block.tone === "accent"
          ? palette.accentBorder
          : palette.border;
      const color =
        block.tone === "sky"
          ? palette.skyText
          : block.tone === "accent"
          ? palette.accentText
          : palette.textPrimary;

      for (const item of block.items) {
        ctx.font = font;
        const estW = Math.ceil(ctx.measureText(item).width + 24);
        if (cx > x && cx + estW > x + CONTENT_W) {
          cx = x;
          cy += chipH + gap;
        }
        const { w } = drawPill(ctx, cx, cy, item, {
          bg,
          border,
          color,
          font,
          height: chipH,
          padX: 11,
        });
        cx += w + gap;
      }
      return y + h;
    }
    case "textLine": {
      if (block.text) {
        ctx.font = block.font;
        ctx.fillStyle = block.color;
        ctx.textBaseline = "top";
        ctx.fillText(block.text, x + (block.indentX ?? 0), y + 2);
      }
      return y + h;
    }
    case "decisionItem": {
      const boxH = h - 6;
      roundedRectPath(ctx, x, y, CONTENT_W, boxH, 10);
      ctx.fillStyle = palette.accentSoft;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = palette.accentBorder;
      ctx.stroke();

      // Left accent bar
      roundedRectPath(ctx, x, y, 4, boxH, 2);
      ctx.fillStyle = palette.accent;
      ctx.fill();

      // Check dot
      ctx.beginPath();
      ctx.arc(x + 22, y + 19, 6, 0, Math.PI * 2);
      ctx.fillStyle = palette.accent;
      ctx.fill();

      ctx.font = `600 16px ${FONT_SANS}`;
      ctx.fillStyle = palette.textPrimary;
      ctx.textBaseline = "top";
      block.lines.forEach((ln, idx) => {
        ctx.fillText(ln, x + 38, y + 9 + idx * 24);
      });
      return y + h;
    }
    case "actionItem": {
      const boxH = h - 6;
      roundedRectPath(ctx, x, y, CONTENT_W, boxH, 10);
      ctx.fillStyle = palette.canvasBg;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = palette.border;
      ctx.stroke();

      // Checkbox
      const cbX = x + 14;
      const cbY = y + 11;
      roundedRectPath(ctx, cbX, cbY, 16, 16, 4);
      ctx.fillStyle = block.completed ? palette.accent : palette.surfaceBg;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = block.completed ? palette.accent : palette.border;
      ctx.stroke();

      if (block.completed) {
        ctx.strokeStyle = palette.mode === "dark" ? "#0d1117" : "#ffffff";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cbX + 3.5, cbY + 8);
        ctx.lineTo(cbX + 6.5, cbY + 11.5);
        ctx.lineTo(cbX + 12.5, cbY + 4.5);
        ctx.stroke();
      }

      ctx.font = `500 16px ${FONT_SANS}`;
      ctx.fillStyle = block.completed ? palette.textSecondary : palette.textPrimary;
      ctx.textBaseline = "top";
      block.textLines.forEach((ln, idx) => {
        ctx.fillText(ln, x + 40, y + 9 + idx * 24);
      });

      if (block.metaText) {
        ctx.font = `13px ${FONT_MONO}`;
        ctx.fillStyle = palette.skyText;
        ctx.fillText(
          block.metaText,
          x + 40,
          y + 10 + block.textLines.length * 24
        );
      }

      return y + h;
    }
  }
}

function drawHeroHeader(
  ctx: CanvasRenderingContext2D,
  meeting: MeetingNote,
  opts: MeetingExportOptions,
  palette: MeetingExportPalette,
  x: number,
  y: number,
  measureOnly = false
): number {
  const titleFont = `700 28px ${FONT_SANS}`;
  const titleLines = wrapTextLines(
    (s) => {
      ctx.font = titleFont;
      return ctx.measureText(s).width;
    },
    meeting.title,
    CONTENT_W
  );

  const metaChips: string[] = [
    `${formatDisplayDate(meeting.date)} (${meeting.date})`,
    ...(formatMeetingTimeRange(meeting.startTime, meeting.endTime)
      ? [formatMeetingTimeRange(meeting.startTime, meeting.endTime)]
      : []),
    ...(meeting.location ? [meeting.location] : []),
  ];
  const metaH = measureChipsHeight(ctx, metaChips, CONTENT_W);
  const topBarH = 54;
  const titleH = titleLines.length * 36;
  const totalH = topBarH + 14 + titleH + 12 + metaH + 14;

  if (measureOnly) return totalH;

  let curY = y;
  drawAppEmblem(ctx, x, curY, 44, palette);

  ctx.font = `700 16px ${FONT_SANS}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.textBaseline = "top";
  ctx.fillText(
    opts.headerBadgeText.trim() || `${opts.ownerDisplayName} · Tracker`,
    x + 58,
    curY + 3
  );

  ctx.font = `12px ${FONT_MONO}`;
  ctx.fillStyle = palette.textSecondary;
  ctx.fillText(
    `MINUTES OF MEETING · ${opts.ownerHandle}`,
    x + 58,
    curY + 25
  );

  // Category Pill pinned right
  const catLabel = meeting.groupName
    ? `${opts.categoryName} · ${meeting.groupName}`
    : opts.categoryName;
  ctx.font = `600 13px ${FONT_SANS}`;
  const pillW = Math.min(340, Math.ceil(ctx.measureText(catLabel).width + 26));
  const clampedCat =
    ctx.measureText(catLabel).width + 26 > 340
      ? catLabel.slice(0, 28) + "…"
      : catLabel;
  drawPill(ctx, x + CONTENT_W - pillW, curY + 7, clampedCat, {
    bg: palette.accentSoft,
    border: palette.accentBorder,
    color: palette.accentText,
    font: `600 13px ${FONT_SANS}`,
    height: 30,
    padX: 13,
  });

  curY += topBarH + 14;

  ctx.font = titleFont;
  ctx.fillStyle = palette.textPrimary;
  ctx.textBaseline = "top";
  titleLines.forEach((ln) => {
    ctx.fillText(ln, x, curY);
    curY += 36;
  });

  curY += 12;

  // Date/Time/Location chips
  let mx = x;
  let my = curY;
  const chipFont = `500 13px ${FONT_MONO}`;
  for (const m of metaChips) {
    ctx.font = chipFont;
    const estW = Math.ceil(ctx.measureText(m).width + 24);
    if (mx > x && mx + estW > x + CONTENT_W) {
      mx = x;
      my += 34;
    }
    const { w } = drawPill(ctx, mx, my, m, {
      bg: palette.canvasBg,
      border: palette.border,
      color: palette.textSecondary,
      font: chipFont,
      height: 28,
      padX: 12,
    });
    mx += w + 8;
  }

  curY += metaH + 4;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, curY);
  ctx.lineTo(x + CONTENT_W, curY);
  ctx.stroke();

  return y + totalH;
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  footerY: number,
  footerH: number,
  opts: MeetingExportOptions,
  meetingDate: string,
  pageInfo: string | null,
  palette: MeetingExportPalette
) {
  ctx.strokeStyle = palette.borderMuted;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX + CARD_PAD_X, footerY);
  ctx.lineTo(cardX + CARD_OUTER_W - CARD_PAD_X, footerY);
  ctx.stroke();

  ctx.font = `12px ${FONT_MONO}`;
  ctx.fillStyle = palette.textSecondary;
  ctx.textBaseline = "middle";
  const midY = footerY + footerH / 2;

  if (opts.showFooter) {
    ctx.fillText(
      `Prepared by ${opts.ownerDisplayName} (${opts.ownerHandle}) · ${meetingDate}`,
      cardX + CARD_PAD_X,
      midY
    );
  }
  if (pageInfo) {
    const pw = ctx.measureText(pageInfo).width;
    ctx.fillText(pageInfo, cardX + CARD_OUTER_W - CARD_PAD_X - pw, midY);
  }
}

export function renderMeetingToSingleCanvas(
  meeting: MeetingNote,
  opts: MeetingExportOptions,
  pixelScale = 2
): HTMLCanvasElement {
  const palette = resolveExportPalette(opts.themeMode, opts.accentTheme);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is not available.");
  }

  const headerH = drawHeroHeader(ctx, meeting, opts, palette, 0, 0, true);
  const blocks = buildBodyBlocks(ctx, meeting, opts, palette);
  const bodyH = blocks.reduce((acc, b) => acc + measureBlockHeight(ctx, b), 0);
  const footerH = opts.showFooter ? 48 : 16;

  const cardH = Math.ceil(32 + headerH + 14 + bodyH + 16 + footerH);
  const logicalW = CARD_OUTER_W + OUTER_PAD * 2;
  const logicalH = cardH + OUTER_PAD * 2;

  canvas.width = Math.round(logicalW * pixelScale);
  canvas.height = Math.round(logicalH * pixelScale);

  const drawCtx = canvas.getContext("2d");
  if (!drawCtx) throw new Error("Canvas 2D context unavailable.");
  drawCtx.scale(pixelScale, pixelScale);

  // Canvas backdrop matching App canvas
  drawCtx.fillStyle = palette.canvasBg;
  drawCtx.fillRect(0, 0, logicalW, logicalH);

  // Card Surface container
  const cardX = OUTER_PAD;
  const cardY = OUTER_PAD;
  roundedRectPath(drawCtx, cardX, cardY, CARD_OUTER_W, cardH, 20);
  drawCtx.fillStyle = palette.surfaceBg;
  drawCtx.fill();
  drawCtx.lineWidth = 1.5;
  drawCtx.strokeStyle = palette.border;
  drawCtx.stroke();

  let curY = drawHeroHeader(
    drawCtx,
    meeting,
    opts,
    palette,
    cardX + CARD_PAD_X,
    cardY + 32,
    false
  );
  curY += 14;

  for (const block of blocks) {
    curY = drawBlock(drawCtx, block, cardX + CARD_PAD_X, curY, palette);
  }

  if (opts.showFooter) {
    drawFooter(
      drawCtx,
      cardX,
      cardY + cardH - footerH,
      footerH,
      opts,
      meeting.date,
      null,
      palette
    );
  }

  return canvas;
}

export function renderMeetingToPdfCanvases(
  meeting: MeetingNote,
  opts: MeetingExportOptions,
  pixelScale = 2
): HTMLCanvasElement[] {
  const palette = resolveExportPalette(opts.themeMode, opts.accentTheme);
  const measureCanvas = document.createElement("canvas");
  const measureCtx = measureCanvas.getContext("2d");
  if (!measureCtx) throw new Error("Canvas 2D context unavailable.");

  // Maintain exact A4 aspect ratio (595.28 / 841.89)
  const logicalW = CARD_OUTER_W + OUTER_PAD * 2;
  const logicalH = Math.round((logicalW * 841.89) / 595.28);
  const cardX = OUTER_PAD;
  const cardY = OUTER_PAD;
  const cardH = logicalH - OUTER_PAD * 2;
  const footerH = 48;

  const firstHeaderH = drawHeroHeader(
    measureCtx,
    meeting,
    opts,
    palette,
    0,
    0,
    true
  );
  const contHeaderH = 64;
  const blocks = buildBodyBlocks(measureCtx, meeting, opts, palette);

  // Partition blocks cleanly into pages without splitting a single block/line
  const pagesBlocks: RenderBlock[][] = [[]];
  let pageIdx = 0;
  const maxBodyHeightForPage = (idx: number) =>
    cardH - 32 - (idx === 0 ? firstHeaderH + 14 : contHeaderH + 14) - footerH - 16;

  let usedBodyH = 0;
  for (const block of blocks) {
    const bh = measureBlockHeight(measureCtx, block);
    const limit = maxBodyHeightForPage(pageIdx);
    if (
      pagesBlocks[pageIdx].length > 0 &&
      usedBodyH + bh > limit
    ) {
      pageIdx++;
      pagesBlocks.push([]);
      usedBodyH = 0;
      if (block.type === "spacer") continue;
    }
    pagesBlocks[pageIdx].push(block);
    usedBodyH += bh;
  }

  const totalPages = pagesBlocks.length;

  return pagesBlocks.map((pageBlocks, idx) => {
    const c = document.createElement("canvas");
    c.width = Math.round(logicalW * pixelScale);
    c.height = Math.round(logicalH * pixelScale);
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");
    ctx.scale(pixelScale, pixelScale);

    ctx.fillStyle = palette.canvasBg;
    ctx.fillRect(0, 0, logicalW, logicalH);

    roundedRectPath(ctx, cardX, cardY, CARD_OUTER_W, cardH, 20);
    ctx.fillStyle = palette.surfaceBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    let curY: number;
    if (idx === 0) {
      curY = drawHeroHeader(
        ctx,
        meeting,
        opts,
        palette,
        cardX + CARD_PAD_X,
        cardY + 32,
        false
      );
    } else {
      const topY = cardY + 28;
      ctx.font = `700 18px ${FONT_SANS}`;
      ctx.fillStyle = palette.textPrimary;
      ctx.textBaseline = "top";
      ctx.fillText(
        `${meeting.title.slice(0, 60)}${meeting.title.length > 60 ? "…" : ""}`,
        cardX + CARD_PAD_X,
        topY
      );
      ctx.font = `12px ${FONT_MONO}`;
      ctx.fillStyle = palette.textSecondary;
      ctx.fillText(
        `${opts.categoryName} · ${meeting.date} (Continued)`,
        cardX + CARD_PAD_X,
        topY + 24
      );
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cardX + CARD_PAD_X, topY + 48);
      ctx.lineTo(cardX + CARD_OUTER_W - CARD_PAD_X, topY + 48);
      ctx.stroke();
      curY = cardY + 28 + contHeaderH - 16;
    }

    curY += 14;
    for (const block of pageBlocks) {
      curY = drawBlock(ctx, block, cardX + CARD_PAD_X, curY, palette);
    }

    drawFooter(
      ctx,
      cardX,
      cardY + cardH - footerH,
      footerH,
      opts,
      meeting.date,
      `Page ${idx + 1} of ${totalPages}`,
      palette
    );

    return c;
  });
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function exportMeetingImageBlob(
  meeting: MeetingNote,
  opts: MeetingExportOptions
): Promise<{ blob: Blob; previewUrl: string; width: number; height: number }> {
  const canvas = renderMeetingToSingleCanvas(meeting, opts, 2);
  const previewUrl = canvas.toDataURL("image/png");
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Unable to generate PNG image."));
    }, "image/png");
  });
  return {
    blob,
    previewUrl,
    width: canvas.width,
    height: canvas.height,
  };
}

export function exportMeetingPdfBlob(
  meeting: MeetingNote,
  opts: MeetingExportOptions
): { blob: Blob; pageCount: number } {
  const canvases = renderMeetingToPdfCanvases(meeting, opts, 2);
  const jpegPages: PdfJpegPage[] = canvases.map((c) => {
    const dataUrl = c.toDataURL("image/jpeg", 0.92);
    const base64 = dataUrl.split(",")[1] || "";
    return {
      bytes: base64ToUint8Array(base64),
      widthPx: c.width,
      heightPx: c.height,
    };
  });
  const pdfBytes = buildPdfFromJpegPages(jpegPages);
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);
  return {
    blob: new Blob([copy.buffer], { type: "application/pdf" }),
    pageCount: canvases.length,
  };
}
