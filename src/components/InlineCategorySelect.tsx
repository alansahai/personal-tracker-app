"use client";

import React, { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";

const ADD_NEW_OPTION = "__inline_add_new_category__";

export interface InlineCategoryItem {
  id: string;
  name: string;
}

interface InlineCategorySelectProps<T extends InlineCategoryItem> {
  id?: string;
  ariaLabel?: string;
  addAriaLabel?: string;
  placeholder?: string;
  addOptionLabel?: string;
  value: string;
  categories: T[];
  onChange: (categoryId: string) => void;
  onAddCategory: (name: string) => Promise<T>;
  compact?: boolean;
  selectClassName?: string;
  maxCategories?: number;
}

/**
 * Reusable inline category selector with "+ Add new..." creation flow backed
 * by Firestore persistence. Shared by Expense Log and Meeting Notes modules.
 */
export function InlineCategorySelect<T extends InlineCategoryItem>({
  id,
  ariaLabel,
  addAriaLabel = "Add new category",
  placeholder = "e.g., Custom category",
  addOptionLabel = "+ Add new category...",
  value,
  categories,
  onChange,
  onAddCategory,
  compact = false,
  selectClassName,
  maxCategories = 40,
}: InlineCategorySelectProps<T>) {
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (adding) {
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [adding]);

  const startAdd = () => {
    if (categories.length >= maxCategories) {
      setError(`Maximum of ${maxCategories} categories reached.`);
      setAdding(true);
      return;
    }
    setDraftName("");
    setError(null);
    setAdding(true);
  };

  const cancelAdd = () => {
    setDraftName("");
    setError(null);
    setAdding(false);
    setTimeout(() => selectRef.current?.focus(), 10);
  };

  const handleCreate = async () => {
    const clean = draftName.trim();
    if (!clean) {
      setError("Enter a category name.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await onAddCategory(clean);
      onChange(created.id);
      setDraftName("");
      setAdding(false);
      setTimeout(() => selectRef.current?.focus(), 10);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save category."
      );
    } finally {
      setSaving(false);
    }
  };

  if (adding) {
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            id={id}
            form="inline-category-detached"
            type="text"
            maxLength={50}
            value={draftName}
            disabled={saving}
            onChange={(e) => {
              setDraftName(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                void handleCreate();
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                cancelAdd();
              }
            }}
            placeholder={placeholder}
            aria-label={addAriaLabel}
            className={`min-w-0 flex-1 rounded-xl border border-emerald-500/60 bg-[var(--bg-canvas)] px-3 ${
              compact ? "py-1.5 text-xs" : "py-2 text-sm"
            } text-[var(--text-primary)] outline-none`}
          />
          <button
            type="button"
            disabled={saving || categories.length >= maxCategories}
            onClick={() => void handleCreate()}
            className={`shrink-0 rounded-xl bg-emerald-600 font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 ${
              compact ? "px-2.5 py-1.5 text-xs" : "px-3 py-2 text-xs"
            }`}
          >
            {saving ? "..." : "Add"}
          </button>
          <button
            type="button"
            onClick={cancelAdd}
            aria-label="Cancel adding category"
            className={`shrink-0 rounded-xl border border-[var(--border-default)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] ${
              compact ? "p-1.5" : "p-2"
            }`}
          >
            <X className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
          </button>
        </div>
        {error && (
          <p className="text-[11px] text-[var(--tone-rose)]">{error}</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <select
        ref={selectRef}
        id={id}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => {
          if (e.target.value === ADD_NEW_OPTION) {
            startAdd();
          } else {
            onChange(e.target.value);
          }
        }}
        className={
          selectClassName ||
          `min-w-0 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 ${
            compact ? "py-1.5 text-xs" : "py-2 text-sm"
          } text-[var(--text-primary)] outline-none focus:border-emerald-500`
        }
      >
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
        {categories.length < maxCategories && (
          <option value={ADD_NEW_OPTION}>{addOptionLabel}</option>
        )}
      </select>
      <button
        type="button"
        onClick={startAdd}
        disabled={categories.length >= maxCategories}
        title={
          categories.length >= maxCategories
            ? `Maximum ${maxCategories} categories reached`
            : addAriaLabel
        }
        aria-label={addAriaLabel}
        className={`shrink-0 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-emerald-500/50 hover:text-[var(--tone-green)] disabled:opacity-40 ${
          compact ? "p-1.5" : "p-2.5"
        }`}
      >
        <Plus className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </button>
    </div>
  );
}
