import { describe, expect, it } from "vitest";
import {
  collectAchievementTags,
  filterAchievements,
  formatAchievementsForResume,
} from "@/lib/achievements";
import { achievementSchema } from "@/lib/schemas";
import { Achievement } from "@/types/tracker";

const SAMPLE_ITEMS: Achievement[] = [
  {
    id: "a1",
    schemaVersion: 2,
    title: "Method for Habit State Sync",
    type: "patent",
    date: "2027-02-10",
    issuer: "Indian Patent Office",
    description: "Filed utility patent for deterministic sync conflict resolution.",
    tags: ["distributed-systems", "typescript"],
    links: [{ id: "l1", label: "Filing", url: "https://example.com/patent" }],
    createdAt: "2027-02-10T10:00:00Z",
    updatedAt: "2027-02-10T10:00:00Z",
  },
  {
    id: "a2",
    schemaVersion: 2,
    title: "Google Cloud Associate Engineer",
    type: "certificate",
    date: "2026-11-05",
    issuer: "Google Cloud",
    description: "Certified in Cloud Run, Firestore, and IAM.",
    tags: ["cloud", "firebase"],
    links: [],
    createdAt: "2026-11-05T10:00:00Z",
    updatedAt: "2026-11-05T10:00:00Z",
  },
  {
    id: "a3",
    schemaVersion: 2,
    title: "National AI Hackathon — 1st Place",
    type: "hackathon",
    date: "2027-01-22",
    issuer: "IEEE",
    description: "Built an offline-first productivity assistant in 36 hours.",
    tags: ["ai", "typescript"],
    links: [{ id: "l2", label: "Demo", url: "https://example.com/demo" }],
    createdAt: "2027-01-22T18:00:00Z",
    updatedAt: "2027-01-22T18:00:00Z",
  },
];

describe("achievement vault filters, schema strictness, and resume export", () => {
  it("filters achievements by search query, type, tag, and year", () => {
    expect(filterAchievements(SAMPLE_ITEMS, { type: "patent" })).toHaveLength(1);
    expect(filterAchievements(SAMPLE_ITEMS, { year: "2027" })).toHaveLength(2);
    expect(
      filterAchievements(SAMPLE_ITEMS, { tag: "typescript" }).map((a) => a.id)
    ).toEqual(["a1", "a3"]);
    expect(
      filterAchievements(SAMPLE_ITEMS, { query: "firestore" }).map((a) => a.id)
    ).toEqual(["a2"]);

    const tags = collectAchievementTags(SAMPLE_ITEMS);
    expect(tags[0]).toEqual({ tag: "typescript", count: 2 });
  });

  it("rejects file upload / blob fields in strict achievement schema", () => {
    const res = achievementSchema.safeParse({
      ...SAMPLE_ITEMS[0],
      fileUrl: "https://example.com/cert.pdf",
    });
    expect(res.success).toBe(false);
  });

  it("exports grouped and chronological resume-ready text cleanly", () => {
    const grouped = formatAchievementsForResume(SAMPLE_ITEMS, {
      groupByType: true,
      includeLinks: true,
    });
    expect(grouped).toContain("PATENTS");
    expect(grouped).toContain("CERTIFICATES");
    expect(grouped).toContain("HACKATHONS");
    expect(grouped).toContain("Method for Habit State Sync — Indian Patent Office");
    expect(grouped).toContain("Filing: https://example.com/patent");

    const flatNoLinks = formatAchievementsForResume(SAMPLE_ITEMS, {
      groupByType: false,
      includeLinks: false,
    });
    expect(flatNoLinks).toContain("[Patent] Method for Habit State Sync");
    expect(flatNoLinks).not.toContain("https://example.com/patent");
  });
});
