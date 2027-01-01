"use client";

import React, { useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { formatDisplayDate, toLocalDateKey } from "@/lib/dates";
import {
  ACHIEVEMENT_TYPE_META,
  collectAchievementTags,
  filterAchievements,
  formatAchievementsForResume,
} from "@/lib/achievements";
import { triggerFileDownload } from "@/lib/download";
import { Achievement, AchievementType, ProjectLink } from "@/types/tracker";
import { PageBanner } from "./PageBanner";
import { ModalDialog } from "./ModalDialog";
import {
  Award,
  Calendar,
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Link2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Trophy,
  X,
} from "lucide-react";

const TYPE_OPTIONS: AchievementType[] = [
  "certificate",
  "patent",
  "hackathon",
  "event",
  "other",
];

function TypeIcon({
  type,
  className = "h-4 w-4",
}: {
  type: AchievementType;
  className?: string;
}) {
  switch (type) {
    case "patent":
      return <ShieldCheck className={`${className} text-[var(--tone-sky)]`} />;
    case "hackathon":
      return <Trophy className={`${className} text-[var(--tone-amber)]`} />;
    case "event":
      return <Calendar className={`${className} text-[var(--tone-green)]`} />;
    case "certificate":
      return <Award className={`${className} text-[var(--tone-green)]`} />;
    default:
      return <Sparkles className={`${className} text-[var(--tone-sky)]`} />;
  }
}

export function VaultView() {
  const {
    achievements,
    addAchievement,
    updateAchievement,
    deleteAchievement,
  } = useTracker();

  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | AchievementType>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");

  // Add / Edit modal (explicitly text & verified external links only; NO file uploads)
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Achievement | null>(null);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<AchievementType>("certificate");
  const [date, setDate] = useState(() => toLocalDateKey(new Date()));
  const [issuer, setIssuer] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [links, setLinks] = useState<ProjectLink[]>([]);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Resume export modal
  const [resumeOpen, setResumeOpen] = useState(false);
  const [groupByType, setGroupByType] = useState(true);
  const [includeLinks, setIncludeLinks] = useState(true);
  const [copied, setCopied] = useState(false);

  const todayKey = toLocalDateKey(new Date());

  const allTags = useMemo(
    () => collectAchievementTags(achievements),
    [achievements]
  );

  const allYears = useMemo(() => {
    const years = Array.from(
      new Set(achievements.map((a) => a.date.slice(0, 4)).filter(Boolean))
    ).sort((a, b) => b.localeCompare(a));
    return years;
  }, [achievements]);

  const filtered = useMemo(
    () =>
      filterAchievements(achievements, {
        query: searchQuery,
        type: typeFilter,
        tag: tagFilter === "all" ? null : tagFilter,
        year: yearFilter,
      }),
    [achievements, searchQuery, typeFilter, tagFilter, yearFilter]
  );

  const resumePreview = useMemo(
    () =>
      formatAchievementsForResume(filtered, {
        groupByType,
        includeLinks,
      }),
    [filtered, groupByType, includeLinks]
  );

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setType("certificate");
    setDate(todayKey);
    setIssuer("");
    setDescription("");
    setTags([]);
    setTagInput("");
    setLinks([]);
    setLinkLabel("");
    setLinkUrl("");
    setLinkError(null);
    setModalOpen(true);
  };

  const openEdit = (item: Achievement) => {
    setEditing(item);
    setTitle(item.title);
    setType(item.type);
    setDate(item.date);
    setIssuer(item.issuer);
    setDescription(item.description);
    setTags(item.tags);
    setTagInput("");
    setLinks(item.links);
    setLinkLabel("");
    setLinkUrl("");
    setLinkError(null);
    setModalOpen(true);
  };

  const handleAddTag = () => {
    const clean = tagInput.trim().toLowerCase().slice(0, 40);
    if (!clean) return;
    if (!tags.includes(clean) && tags.length < 20) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput("");
  };

  const handleAddLink = () => {
    const cleanLabel = linkLabel.trim();
    const cleanUrl = linkUrl.trim();
    if (!cleanLabel || !cleanUrl) return;
    if (!/^https?:\/\/.+/i.test(cleanUrl)) {
      setLinkError("Link URL must start with https:// or http://");
      return;
    }
    setLinkError(null);
    setLinks((prev) => [
      ...prev,
      { id: `alnk_${Date.now()}_${prev.length}`, label: cleanLabel, url: cleanUrl },
    ]);
    setLinkLabel("");
    setLinkUrl("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        type,
        date: date || todayKey,
        issuer: issuer.trim(),
        description: description.trim(),
        tags,
        links,
      };
      if (editing) {
        await updateAchievement(editing.id, payload);
      } else {
        await addAchievement(payload);
      }
      setModalOpen(false);
    } catch {
      // Banner handles Firestore errors
    } finally {
      setSaving(false);
    }
  };

  const handleCopyResume = async () => {
    try {
      await navigator.clipboard.writeText(resumePreview);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures on non-HTTPS fallback
    }
  };

  return (
    <div className="space-y-5">
      <PageBanner
        title="Achievement Vault"
        subtitle="Store certificates, patents, hackathon wins, and milestones as clean text & links (no file uploads) with resume-ready export."
        icon={<Award className="h-4 w-4 shrink-0 text-[var(--tone-amber)]" />}
        actions={
          <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:items-center">
            <button
              type="button"
              disabled={achievements.length === 0}
              onClick={() => {
                setCopied(false);
                setResumeOpen(true);
              }}
              className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-sky-500/40 disabled:opacity-50 sm:flex-initial"
            >
              <FileText className="h-3.5 w-3.5 text-[var(--tone-sky)]" />
              Resume Export
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 sm:flex-initial"
            >
              <Plus className="h-4 w-4" />
              Add Achievement
            </button>
          </div>
        }
      />

      {/* Summary Counts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] text-[var(--text-secondary)]">Total</p>
          <p className="mt-1 font-mono-num text-lg font-bold">
            {achievements.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] text-[var(--text-secondary)]">
            Certificates
          </p>
          <p className="mt-1 font-mono-num text-lg font-bold text-[var(--tone-green)]">
            {achievements.filter((a) => a.type === "certificate").length}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] text-[var(--text-secondary)]">Patents</p>
          <p className="mt-1 font-mono-num text-lg font-bold text-[var(--tone-sky)]">
            {achievements.filter((a) => a.type === "patent").length}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] text-[var(--text-secondary)]">
            Hackathons &amp; Events
          </p>
          <p className="mt-1 font-mono-num text-lg font-bold text-[var(--tone-amber)]">
            {
              achievements.filter(
                (a) => a.type === "hackathon" || a.type === "event"
              ).length
            }
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="text"
              aria-label="Search achievements"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, issuers, skills, tags..."
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)]"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter by tag"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="min-h-[34px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs"
            >
              <option value="all">All tags</option>
              {allTags.map((t) => (
                <option key={t.tag} value={t.tag}>
                  #{t.tag} ({t.count})
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by year"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="min-h-[34px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono-num text-xs"
            >
              <option value="all">All years</option>
              {allYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter("all")}
            className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium ${
              typeFilter === "all"
                ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)]"
            }`}
          >
            All ({achievements.length})
          </button>
          {TYPE_OPTIONS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium ${
                typeFilter === t
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)]"
              }`}
            >
              {ACHIEVEMENT_TYPE_META[t].label}
            </button>
          ))}
        </div>
      </div>

      {/* Achievement List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center">
          <Award className="mx-auto h-8 w-8 text-[var(--text-secondary)]" />
          <p className="mt-3 text-sm font-semibold">
            {achievements.length === 0
              ? "Your Achievement Vault is empty"
              : "No achievements match these filters"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-secondary)]">
            Save certifications, patents, hackathon finishes, or talks with
            reference links so you can generate resume bullets anytime.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-0.5 text-[11px] font-semibold">
                      <TypeIcon type={item.type} className="h-3.5 w-3.5" />
                      {ACHIEVEMENT_TYPE_META[item.type].label}
                    </span>
                    <span className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                      {formatDisplayDate(item.date)}
                    </span>
                    {item.issuer && (
                      <span className="text-xs font-medium text-[var(--tone-sky)]">
                        · {item.issuer}
                      </span>
                    )}
                  </div>

                  <h2 className="text-sm font-bold text-[var(--text-primary)] sm:text-base">
                    {item.title}
                  </h2>

                  {item.description && (
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                  )}

                  {(item.tags.length > 0 || item.links.length > 0) && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {item.tags.map((tg) => (
                        <span
                          key={tg}
                          className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                        >
                          #{tg}
                        </span>
                      ))}
                      {item.links.map((lnk) => (
                        <a
                          key={lnk.id}
                          href={lnk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--tone-sky)] hover:border-sky-500/40"
                        >
                          <Link2 className="h-3 w-3" />
                          {lnk.label}
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center justify-end gap-1.5 border-t border-[var(--border-muted)] pt-2.5 sm:border-0 sm:pt-0">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    aria-label={`Edit ${item.title}`}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteAchievement(item.id).catch(() => {})}
                    aria-label={`Delete ${item.title}`}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add / Edit Achievement Modal (Text & External Links Only) */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Achievement" : "Add Achievement"}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="ach-title"
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Title *
            </label>
            <input
              id="ach-title"
              type="text"
              required
              autoFocus
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Google Cloud Professional Architect / Smart India Hackathon Winner"
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="ach-type"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Type
              </label>
              <select
                id="ach-type"
                value={type}
                onChange={(e) => setType(e.target.value as AchievementType)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              >
                {TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {ACHIEVEMENT_TYPE_META[t].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="ach-date"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Date
              </label>
              <input
                id="ach-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value || todayKey)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ach-issuer"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Issuer / Organizer
              </label>
              <input
                id="ach-issuer"
                type="text"
                maxLength={120}
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                placeholder="e.g. Google / IEEE / USPTO"
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ach-desc"
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Description &amp; Impact (resume bullet context)
            </label>
            <textarea
              id="ach-desc"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Quantifiable impact, patent application # or scope..."
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm"
            />
          </div>

          {/* Tags */}
          <div className="space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
              <Tag className="h-3.5 w-3.5" />
              Tags ({tags.length})
            </span>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tg) => (
                  <span
                    key={tg}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs"
                  >
                    #{tg}
                    <button
                      type="button"
                      onClick={() =>
                        setTags((prev) => prev.filter((item) => item !== tg))
                      }
                      aria-label={`Remove tag ${tg}`}
                      className="text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Add achievement tag"
                maxLength={40}
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Add skill or domain tag..."
                className="flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleAddTag}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                Add
              </button>
            </div>
          </div>

          {/* Optional External Reference Links */}
          <div className="space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              Optional Links ({links.length}) — external URLs only, no file uploads
            </span>
            {links.map((lnk) => (
              <div
                key={lnk.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              >
                <span className="truncate">
                  <strong>{lnk.label}:</strong> {lnk.url}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLinks((prev) => prev.filter((l) => l.id !== lnk.id))
                  }
                  aria-label={`Remove link ${lnk.label}`}
                  className="text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_1fr_auto]">
              <input
                type="text"
                aria-label="Reference link label"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Credential URL"
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              />
              <input
                type="url"
                aria-label="Reference link URL"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleAddLink}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                Add
              </button>
            </div>
            {linkError && (
              <p className="text-[11px] text-[var(--tone-rose)]">{linkError}</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {saving ? "Saving..." : editing ? "Save Changes" : "Save"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Resume-Ready Text Export Modal */}
      <ModalDialog
        open={resumeOpen}
        onClose={() => setResumeOpen(false)}
        title="Resume-Ready Achievement Export"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={groupByType}
                onChange={(e) => setGroupByType(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Group by achievement type
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeLinks}
                onChange={(e) => setIncludeLinks(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Include reference links
            </label>
          </div>

          <textarea
            readOnly
            aria-label="Resume-ready achievement text"
            rows={12}
            value={resumePreview}
            className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 font-mono-num text-xs leading-relaxed text-[var(--text-primary)]"
          />

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={handleCopyResume}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold hover:border-emerald-500/40"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--tone-green)]" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[var(--tone-sky)]" />
                  Copy Resume Text
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  `alan-achievements-resume-${todayKey}.txt`,
                  resumePreview + "\n",
                  "text/plain;charset=utf-8"
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Download className="h-3.5 w-3.5" />
              Download .txt
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
