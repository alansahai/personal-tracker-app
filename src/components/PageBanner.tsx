"use client";

import React from "react";

interface PageBannerProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

/**
 * Shared top banner card to keep heading scale, spacing, border radius,
 * and mobile wrapping identical across all primary tracker views.
 */
export function PageBanner({
  title,
  subtitle,
  icon,
  actions,
}: PageBannerProps) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2">
          {icon}
          <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl">
            {title}
          </h1>
        </div>
        {subtitle && (
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
          {actions}
        </div>
      )}
    </section>
  );
}
