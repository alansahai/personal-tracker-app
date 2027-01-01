import { Achievement, AchievementType } from "@/types/tracker";
import { parseLocalDateKey } from "./dates";

export const ACHIEVEMENT_TYPE_META: Record<
  AchievementType,
  { label: string; pluralLabel: string }
> = {
  certificate: { label: "Certificate", pluralLabel: "Certificates" },
  patent: { label: "Patent", pluralLabel: "Patents" },
  hackathon: { label: "Hackathon", pluralLabel: "Hackathons" },
  event: { label: "Event", pluralLabel: "Events" },
  other: { label: "Other", pluralLabel: "Other Achievements" },
};

export function formatAchievementMonthYear(dateKey: string): string {
  const dt = parseLocalDateKey(dateKey);
  return dt.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
}

export function collectAchievementTags(
  items: Achievement[]
): Array<{ tag: string; count: number }> {
  const map = new Map<string, number>();
  for (const item of items) {
    for (const raw of item.tags) {
      const clean = raw.trim().toLowerCase();
      if (!clean) continue;
      map.set(clean, (map.get(clean) || 0) + 1);
    }
  }
  return Array.from(map.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export function filterAchievements(
  items: Achievement[],
  options: {
    query?: string;
    type?: "all" | AchievementType;
    tag?: string | null;
    year?: string;
  } = {}
): Achievement[] {
  const q = (options.query || "").trim().toLowerCase();
  const type = options.type || "all";
  const tag = (options.tag || "").trim().toLowerCase();
  const year = (options.year || "all").trim();

  return items
    .filter((item) => type === "all" || item.type === type)
    .filter((item) => year === "all" || item.date.startsWith(`${year}-`))
    .filter(
      (item) =>
        !tag || item.tags.some((t) => t.toLowerCase() === tag)
    )
    .filter((item) => {
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.issuer.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

function formatBullet(
  item: Achievement,
  options: { includeLinks: boolean; includeTypeLabel: boolean }
): string {
  const dateLabel = formatAchievementMonthYear(item.date);
  const typePart = options.includeTypeLabel
    ? `[${ACHIEVEMENT_TYPE_META[item.type].label}] `
    : "";
  const issuerPart = item.issuer ? ` — ${item.issuer}` : "";
  const lines = [`- ${typePart}${item.title}${issuerPart} (${dateLabel})`];

  const details: string[] = [];
  if (item.description.trim()) {
    details.push(item.description.trim().replace(/\s+/g, " "));
  }
  if (item.tags.length > 0) {
    details.push(`Skills/Tags: ${item.tags.join(", ")}`);
  }
  if (options.includeLinks && item.links.length > 0) {
    details.push(
      item.links.map((l) => `${l.label}: ${l.url}`).join(" | ")
    );
  }
  if (details.length > 0) {
    lines.push(`  ${details.join(" | ")}`);
  }
  return lines.join("\n");
}

/**
 * Formats selected achievements as clean, copy/paste-ready resume text.
 */
export function formatAchievementsForResume(
  items: Achievement[],
  options: { groupByType?: boolean; includeLinks?: boolean } = {}
): string {
  const groupByType = options.groupByType ?? true;
  const includeLinks = options.includeLinks ?? true;
  const sorted = [...items].sort((a, b) => b.date.localeCompare(a.date));

  if (sorted.length === 0) {
    return "ACHIEVEMENTS & CREDENTIALS\n(No matching entries)";
  }

  if (!groupByType) {
    return [
      "ACHIEVEMENTS & CREDENTIALS",
      ...sorted.map((item) =>
        formatBullet(item, { includeLinks, includeTypeLabel: true })
      ),
    ].join("\n");
  }

  const order: AchievementType[] = [
    "patent",
    "certificate",
    "hackathon",
    "event",
    "other",
  ];
  const sections: string[] = ["ACHIEVEMENTS & CREDENTIALS"];
  for (const type of order) {
    const bucket = sorted.filter((x) => x.type === type);
    if (bucket.length === 0) continue;
    sections.push("");
    sections.push(ACHIEVEMENT_TYPE_META[type].pluralLabel.toUpperCase());
    for (const item of bucket) {
      sections.push(
        formatBullet(item, { includeLinks, includeTypeLabel: false })
      );
    }
  }
  return sections.join("\n");
}
