"use client";

import React from "react";
import { MeetingCategory } from "@/types/tracker";
import { InlineCategorySelect } from "./InlineCategorySelect";

interface MeetingCategorySelectProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  categories: MeetingCategory[];
  onChange: (categoryId: string) => void;
  onAddCategory: (name: string) => Promise<MeetingCategory>;
  compact?: boolean;
  selectClassName?: string;
}

/**
 * Meeting category / group picker with inline "+ Add new category..."
 * persisted to `meetingSettings/config` so custom categories appear on all
 * future meetings.
 */
export function MeetingCategorySelect({
  ariaLabel = "Meeting category",
  ...rest
}: MeetingCategorySelectProps) {
  return (
    <InlineCategorySelect<MeetingCategory>
      {...rest}
      ariaLabel={ariaLabel}
      addAriaLabel="New meeting category name"
      placeholder="e.g. Youth Choir, NSS Club, Client"
      addOptionLabel="+ Add new category..."
    />
  );
}
