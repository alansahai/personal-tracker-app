"use client";

import React from "react";
import { ExpenseCategory } from "@/types/tracker";
import { InlineCategorySelect } from "./InlineCategorySelect";

interface ExpenseCategorySelectProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  categories: ExpenseCategory[];
  onChange: (categoryId: string) => void;
  onAddCategory: (name: string) => Promise<ExpenseCategory>;
  compact?: boolean;
  selectClassName?: string;
}

/**
 * Expense category picker backed by `expenseSettings/config`.
 */
export function ExpenseCategorySelect({
  ariaLabel = "Expense category",
  ...rest
}: ExpenseCategorySelectProps) {
  return (
    <InlineCategorySelect<ExpenseCategory>
      {...rest}
      ariaLabel={ariaLabel}
      addAriaLabel="New expense category name"
      placeholder="e.g. Subscriptions, Travel"
      addOptionLabel="+ Add new category..."
    />
  );
}
