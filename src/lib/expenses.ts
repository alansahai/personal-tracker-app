import {
  CURRENT_SCHEMA_VERSION,
  Expense,
  ExpenseCategory,
  ExpensePaymentMethod,
  ExpenseRecurrence,
  ExpenseRecurrenceFrequency,
  ExpenseSettings,
} from "@/types/tracker";
import { addCalendarDays, isValidDateKey, toLocalDateKey } from "./dates";

export const DEFAULT_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  { id: "food", name: "Food & Dining", budgetPaise: null },
  { id: "groceries", name: "Groceries", budgetPaise: null },
  { id: "transport", name: "Transport", budgetPaise: null },
  { id: "bills", name: "Bills & Utilities", budgetPaise: null },
  { id: "health", name: "Health", budgetPaise: null },
  { id: "learning", name: "Learning & Books", budgetPaise: null },
  { id: "entertainment", name: "Entertainment", budgetPaise: null },
  { id: "other", name: "Other", budgetPaise: null },
];

export function createDefaultExpenseSettings(
  nowIso: string = new Date().toISOString()
): ExpenseSettings {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    monthlyBudgetPaise: null,
    categories: DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ ...c })),
    updatedAt: nowIso,
  };
}

/**
 * Builds a clean, collision-free ExpenseCategory from user input, returning an
 * existing category when a case-insensitive name match already exists.
 */
export function createExpenseCategory(
  name: string,
  existingCategories: Pick<ExpenseCategory, "id" | "name" | "budgetPaise">[],
  budgetPaise: number | null = null
): { category: ExpenseCategory; isDuplicate: boolean } | null {
  const clean = name.trim().slice(0, 50);
  if (!clean) return null;

  const existing = existingCategories.find(
    (c) => c.name.trim().toLowerCase() === clean.toLowerCase()
  );
  if (existing) {
    return {
      category: {
        id: existing.id,
        name: existing.name,
        budgetPaise: existing.budgetPaise ?? null,
      },
      isDuplicate: true,
    };
  }

  const slugBase = clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
  const baseId = slugBase || "cat";
  const takenIds = new Set(existingCategories.map((c) => c.id));
  let id = baseId;
  let suffix = 2;
  while (takenIds.has(id)) {
    id = `${baseId}-${suffix++}`;
  }

  return {
    category: { id, name: clean, budgetPaise },
    isDuplicate: false,
  };
}

/**
 * Parses a decimal INR string (e.g., "149.50" or "₹1,200") into exact integer paise
 * without floating-point rounding drift.
 */
export function rupeesInputToPaise(raw: string | number): number | null {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/[₹,\s]/g, "");
  if (!cleaned) return null;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;

  const whole = Number(match[1]);
  const fracStr = (match[2] || "").padEnd(2, "0");
  const frac = Number(fracStr);
  const paise = whole * 100 + frac;

  if (!Number.isSafeInteger(paise) || paise < 1 || paise > 1_000_000_000) {
    return null;
  }
  return paise;
}

export function paiseToRupeesInput(paise: number): string {
  const safe = Math.max(0, Math.trunc(paise));
  if (safe % 100 === 0) return String(safe / 100);
  return (safe / 100).toFixed(2);
}

export function formatInrFromPaise(paise: number, compact = false): string {
  const safe = Math.trunc(paise);
  const isWhole = safe % 100 === 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: compact && isWhole ? 0 : 2,
    maximumFractionDigits: compact && isWhole ? 0 : 2,
  }).format(safe / 100);
}

export function getNextExpenseOccurrenceDate(
  dateKey: string,
  frequency: ExpenseRecurrenceFrequency
): string {
  if (frequency === "daily") return addCalendarDays(dateKey, 1);
  if (frequency === "weekly") return addCalendarDays(dateKey, 7);
  const [y, m, d] = dateKey.split("-").map(Number);
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const maxDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(
    clampedDay
  ).padStart(2, "0")}`;
}

export function buildRecurringExpenseDocId(
  templateId: string,
  dateKey: string
): string {
  return `rec_${templateId}__${dateKey}`;
}

export function buildRecurringOccurrenceKey(
  templateId: string,
  dateKey: string
): string {
  return `${templateId}__${dateKey}`;
}

/**
 * Computes due recurring expense entries up to `upToDateKey` without creating
 * duplicates (enforces deterministic doc ID + occurrenceKey + lastGeneratedDate).
 */
export function computeDueRecurringExpenses(
  recurrences: ExpenseRecurrence[],
  existingExpenses: Expense[],
  upToDateKey: string = toLocalDateKey(new Date()),
  nowIso: string = new Date().toISOString()
): {
  expensesToCreate: Array<{ id: string; data: Omit<Expense, "id"> }>;
  templateUpdates: Array<{ id: string; lastGeneratedDate: string }>;
} {
  const existingDocIds = new Set(existingExpenses.map((e) => e.id));
  const existingOccurrenceKeys = new Set(
    existingExpenses
      .map((e) => e.occurrenceKey)
      .filter((k): k is string => Boolean(k))
  );

  const expensesToCreate: Array<{ id: string; data: Omit<Expense, "id"> }> =
    [];
  const templateUpdates: Array<{ id: string; lastGeneratedDate: string }> = [];

  for (const tpl of recurrences) {
    if (!tpl.active || !isValidDateKey(tpl.startDate)) continue;
    if (tpl.startDate > upToDateKey) continue;

    let cursor = tpl.startDate;
    let latestDate = tpl.lastGeneratedDate;
    let guard = 0;

    while (cursor <= upToDateKey && guard < 180) {
      guard++;
      const alreadyPassed =
        tpl.lastGeneratedDate !== null && cursor <= tpl.lastGeneratedDate;

      if (!alreadyPassed) {
        const docId = buildRecurringExpenseDocId(tpl.id, cursor);
        const occKey = buildRecurringOccurrenceKey(tpl.id, cursor);
        if (!existingDocIds.has(docId) && !existingOccurrenceKeys.has(occKey)) {
          existingDocIds.add(docId);
          existingOccurrenceKeys.add(occKey);
          expensesToCreate.push({
            id: docId,
            data: {
              schemaVersion: CURRENT_SCHEMA_VERSION,
              amountPaise: tpl.amountPaise,
              categoryId: tpl.categoryId,
              paymentMethod: tpl.paymentMethod,
              date: cursor,
              note: tpl.note,
              recurringTemplateId: tpl.id,
              occurrenceKey: occKey,
              createdAt: nowIso,
              updatedAt: nowIso,
            },
          });
        }
        if (!latestDate || cursor > latestDate) {
          latestDate = cursor;
        }
      }

      cursor = getNextExpenseOccurrenceDate(cursor, tpl.frequency);
    }

    if (latestDate && latestDate !== tpl.lastGeneratedDate) {
      templateUpdates.push({ id: tpl.id, lastGeneratedDate: latestDate });
    }
  }

  return { expensesToCreate, templateUpdates };
}

export type BudgetWarningLevel = "none" | "approaching" | "exceeded";

export interface CategorySpendItem {
  categoryId: string;
  categoryName: string;
  spentPaise: number;
  budgetPaise: number | null;
  sharePercent: number;
  budgetPercent: number | null;
  warning: BudgetWarningLevel;
}

export interface MonthlyExpenseSummary {
  monthKey: string;
  daysInMonth: number;
  totalSpentPaise: number;
  monthlyBudgetPaise: number | null;
  monthlyBudgetPercent: number | null;
  monthlyWarning: BudgetWarningLevel;
  remainingMonthlyPaise: number | null;
  expenseCount: number;
  paymentTotalsPaise: Record<ExpensePaymentMethod, number>;
  categoryBreakdown: CategorySpendItem[];
  dailySpendPaise: Array<{ day: number; dateKey: string; spentPaise: number }>;
  warnings: Array<{
    scope: "monthly" | "category";
    label: string;
    level: BudgetWarningLevel;
    spentPaise: number;
    budgetPaise: number;
    percent: number;
  }>;
}

export function getBudgetWarningLevel(
  spentPaise: number,
  budgetPaise: number | null
): BudgetWarningLevel {
  if (!budgetPaise || budgetPaise <= 0) return "none";
  if (spentPaise >= budgetPaise) return "exceeded";
  if (spentPaise * 100 >= budgetPaise * 80) return "approaching";
  return "none";
}

export function computeMonthlyExpenseSummary(
  expenses: Expense[],
  settings: ExpenseSettings,
  monthKey: string
): MonthlyExpenseSummary {
  const safeMonth = /^\d{4}-\d{2}$/.test(monthKey)
    ? monthKey
    : toLocalDateKey(new Date()).slice(0, 7);
  const [yNum, mNum] = safeMonth.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(yNum, mNum, 0)).getUTCDate();

  const monthExpenses = expenses.filter((e) => e.date.startsWith(safeMonth));
  let totalSpentPaise = 0;
  const paymentTotalsPaise: Record<ExpensePaymentMethod, number> = {
    upi: 0,
    cash: 0,
    card: 0,
  };
  const byCategory: Record<string, number> = {};
  const byDay: Record<string, number> = {};

  for (const exp of monthExpenses) {
    totalSpentPaise += exp.amountPaise;
    paymentTotalsPaise[exp.paymentMethod] =
      (paymentTotalsPaise[exp.paymentMethod] || 0) + exp.amountPaise;
    byCategory[exp.categoryId] =
      (byCategory[exp.categoryId] || 0) + exp.amountPaise;
    byDay[exp.date] = (byDay[exp.date] || 0) + exp.amountPaise;
  }

  const categoryMap = new Map(settings.categories.map((c) => [c.id, c]));
  const seenCategoryIds = new Set<string>();
  const categoryBreakdown: CategorySpendItem[] = [];

  for (const cat of settings.categories) {
    seenCategoryIds.add(cat.id);
    const spent = byCategory[cat.id] || 0;
    const budgetPercent =
      cat.budgetPaise && cat.budgetPaise > 0
        ? Math.round((spent / cat.budgetPaise) * 100)
        : null;
    categoryBreakdown.push({
      categoryId: cat.id,
      categoryName: cat.name,
      spentPaise: spent,
      budgetPaise: cat.budgetPaise,
      sharePercent:
        totalSpentPaise > 0
          ? Math.round((spent / totalSpentPaise) * 100)
          : 0,
      budgetPercent,
      warning: getBudgetWarningLevel(spent, cat.budgetPaise),
    });
  }

  for (const [catId, spent] of Object.entries(byCategory)) {
    if (seenCategoryIds.has(catId)) continue;
    categoryBreakdown.push({
      categoryId: catId,
      categoryName: categoryMap.get(catId)?.name || catId,
      spentPaise: spent,
      budgetPaise: null,
      sharePercent:
        totalSpentPaise > 0
          ? Math.round((spent / totalSpentPaise) * 100)
          : 0,
      budgetPercent: null,
      warning: "none",
    });
  }

  categoryBreakdown.sort((a, b) => b.spentPaise - a.spentPaise);

  const monthlyBudgetPaise = settings.monthlyBudgetPaise;
  const monthlyBudgetPercent =
    monthlyBudgetPaise && monthlyBudgetPaise > 0
      ? Math.round((totalSpentPaise / monthlyBudgetPaise) * 100)
      : null;
  const monthlyWarning = getBudgetWarningLevel(
    totalSpentPaise,
    monthlyBudgetPaise
  );
  const remainingMonthlyPaise =
    monthlyBudgetPaise !== null ? monthlyBudgetPaise - totalSpentPaise : null;

  const warnings: MonthlyExpenseSummary["warnings"] = [];
  if (monthlyWarning !== "none" && monthlyBudgetPaise) {
    warnings.push({
      scope: "monthly",
      label: `Monthly budget (${safeMonth})`,
      level: monthlyWarning,
      spentPaise: totalSpentPaise,
      budgetPaise: monthlyBudgetPaise,
      percent: monthlyBudgetPercent || 0,
    });
  }
  for (const cat of categoryBreakdown) {
    if (cat.warning !== "none" && cat.budgetPaise) {
      warnings.push({
        scope: "category",
        label: cat.categoryName,
        level: cat.warning,
        spentPaise: cat.spentPaise,
        budgetPaise: cat.budgetPaise,
        percent: cat.budgetPercent || 0,
      });
    }
  }

  const dailySpendPaise = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const dateKey = `${safeMonth}-${String(day).padStart(2, "0")}`;
    return {
      day,
      dateKey,
      spentPaise: byDay[dateKey] || 0,
    };
  });

  return {
    monthKey: safeMonth,
    daysInMonth,
    totalSpentPaise,
    monthlyBudgetPaise,
    monthlyBudgetPercent,
    monthlyWarning,
    remainingMonthlyPaise,
    expenseCount: monthExpenses.length,
    paymentTotalsPaise,
    categoryBreakdown,
    dailySpendPaise,
    warnings,
  };
}

function escapeCsv(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportExpensesToCsv(
  expenses: Expense[],
  categories: ExpenseCategory[]
): string {
  const catNames = new Map(categories.map((c) => [c.id, c.name]));
  const headers = [
    "date",
    "amountInr",
    "amountPaise",
    "category",
    "paymentMethod",
    "note",
    "recurringTemplateId",
    "updatedAt",
  ];
  const sorted = [...expenses].sort((a, b) => b.date.localeCompare(a.date));
  const rows = sorted.map((e) =>
    [
      e.date,
      (e.amountPaise / 100).toFixed(2),
      e.amountPaise,
      catNames.get(e.categoryId) || e.categoryId,
      e.paymentMethod.toUpperCase(),
      e.note,
      e.recurringTemplateId || "",
      e.updatedAt,
    ]
      .map(escapeCsv)
      .join(",")
  );
  return [headers.join(","), ...rows].join("\n");
}
