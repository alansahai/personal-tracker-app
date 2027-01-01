"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { toLocalDateKey, formatShortDate } from "@/lib/dates";
import {
  computeMonthlyExpenseSummary,
  createExpenseCategory,
  exportExpensesToCsv,
  formatInrFromPaise,
  paiseToRupeesInput,
  rupeesInputToPaise,
} from "@/lib/expenses";
import { triggerFileDownload } from "@/lib/download";
import {
  Expense,
  ExpenseCategory,
  ExpensePaymentMethod,
  ExpenseRecurrenceFrequency,
} from "@/types/tracker";
import { PageBanner } from "./PageBanner";
import { ModalDialog } from "./ModalDialog";
import { ExpenseCategorySelect } from "./ExpenseCategorySelect";
import {
  AlertTriangle,
  Banknote,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  Edit3,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  Settings2,
  Smartphone,
  Trash2,
  Wallet,
} from "lucide-react";

const PAYMENT_OPTIONS: {
  id: ExpensePaymentMethod;
  label: string;
  Icon: React.ElementType;
}[] = [
  { id: "upi", label: "UPI", Icon: Smartphone },
  { id: "cash", label: "Cash", Icon: Banknote },
  { id: "card", label: "Card", Icon: CreditCard },
];

function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function ExpensesView() {
  const {
    expenses,
    expenseRecurrences,
    expenseSettings,
    addExpense,
    updateExpense,
    deleteExpense,
    saveExpenseSettings,
    addExpenseCategory,
    addExpenseRecurrence,
    updateExpenseRecurrence,
    deleteExpenseRecurrence,
    syncRecurringExpenses,
  } = useTracker();

  const todayKey = toLocalDateKey(new Date());
  const [selectedMonth, setSelectedMonth] = useState(() =>
    todayKey.slice(0, 7)
  );

  // Quick Add state (never asks for card or bank account numbers)
  const [amountInput, setAmountInput] = useState("");
  const [categoryId, setCategoryId] = useState(
    () => expenseSettings.categories[0]?.id || "food"
  );
  const [paymentMethod, setPaymentMethod] =
    useState<ExpensePaymentMethod>("upi");
  const [dateInput, setDateInput] = useState(todayKey);
  const [noteInput, setNoteInput] = useState("");
  const [quickError, setQuickError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState<
    "all" | ExpensePaymentMethod
  >("all");
  const [selectedDayFilter, setSelectedDayFilter] = useState<string | null>(
    null
  );

  // Edit modal
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editPaymentMethod, setEditPaymentMethod] =
    useState<ExpensePaymentMethod>("upi");
  const [editDate, setEditDate] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Budgets & Categories modal
  const [budgetsOpen, setBudgetsOpen] = useState(false);
  const [draftMonthlyBudget, setDraftMonthlyBudget] = useState("");
  const [draftCategories, setDraftCategories] = useState<
    Array<{ id: string; name: string; budgetRupees: string }>
  >([]);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [savingBudgets, setSavingBudgets] = useState(false);

  // Recurring modal
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [editingRecId, setEditingRecId] = useState<string | null>(null);
  const [recAmount, setRecAmount] = useState("");
  const [recCategoryId, setRecCategoryId] = useState(
    () => expenseSettings.categories[0]?.id || "bills"
  );
  const [recPayment, setRecPayment] = useState<ExpensePaymentMethod>("upi");
  const [recFrequency, setRecFrequency] =
    useState<ExpenseRecurrenceFrequency>("monthly");
  const [recStartDate, setRecStartDate] = useState(todayKey);
  const [recNote, setRecNote] = useState("");
  const [recError, setRecError] = useState<string | null>(null);
  const [savingRec, setSavingRec] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    if (
      !expenseSettings.categories.some((c) => c.id === categoryId) &&
      expenseSettings.categories[0]
    ) {
      setCategoryId(expenseSettings.categories[0].id);
    }
    if (
      !expenseSettings.categories.some((c) => c.id === recCategoryId) &&
      expenseSettings.categories[0]
    ) {
      setRecCategoryId(expenseSettings.categories[0].id);
    }
  }, [expenseSettings.categories, categoryId, recCategoryId]);

  const categoryNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of expenseSettings.categories) {
      m.set(c.id, c.name);
    }
    return m;
  }, [expenseSettings.categories]);

  const summary = useMemo(
    () => computeMonthlyExpenseSummary(expenses, expenseSettings, selectedMonth),
    [expenses, expenseSettings, selectedMonth]
  );

  const maxDailySpend = useMemo(
    () => Math.max(1, ...summary.dailySpendPaise.map((d) => d.spentPaise)),
    [summary.dailySpendPaise]
  );

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses
      .filter((e) => e.date.startsWith(selectedMonth))
      .filter((e) => !selectedDayFilter || e.date === selectedDayFilter)
      .filter((e) => categoryFilter === "all" || e.categoryId === categoryFilter)
      .filter((e) => paymentFilter === "all" || e.paymentMethod === paymentFilter)
      .filter((e) => {
        if (!q) return true;
        const catName = (categoryNameMap.get(e.categoryId) || e.categoryId).toLowerCase();
        return (
          e.note.toLowerCase().includes(q) ||
          catName.includes(q) ||
          e.paymentMethod.includes(q)
        );
      })
      .sort((a, b) =>
        b.date === a.date
          ? b.createdAt.localeCompare(a.createdAt)
          : b.date.localeCompare(a.date)
      );
  }, [
    expenses,
    selectedMonth,
    selectedDayFilter,
    categoryFilter,
    paymentFilter,
    searchQuery,
    categoryNameMap,
  ]);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = rupeesInputToPaise(amountInput);
    if (paise === null) {
      setQuickError("Enter a valid INR amount (up to 2 decimal places, e.g. 250 or 99.50).");
      return;
    }
    setQuickError(null);
    setAdding(true);
    try {
      await addExpense({
        amountPaise: paise,
        categoryId,
        paymentMethod,
        date: dateInput || todayKey,
        note: noteInput.trim(),
        recurringTemplateId: null,
        occurrenceKey: null,
      });
      setAmountInput("");
      setNoteInput("");
      if (dateInput && dateInput.slice(0, 7) !== selectedMonth) {
        setSelectedMonth(dateInput.slice(0, 7));
      }
    } catch {
      // Banner handles Firestore errors
    } finally {
      setAdding(false);
    }
  };

  const openEdit = (exp: Expense) => {
    setEditingExpense(exp);
    setEditAmount(paiseToRupeesInput(exp.amountPaise));
    setEditCategoryId(exp.categoryId);
    setEditPaymentMethod(exp.paymentMethod);
    setEditDate(exp.date);
    setEditNote(exp.note);
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExpense) return;
    const paise = rupeesInputToPaise(editAmount);
    if (paise === null) {
      setEditError("Enter a valid INR amount (e.g. 150 or 49.75).");
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await updateExpense(editingExpense.id, {
        amountPaise: paise,
        categoryId: editCategoryId,
        paymentMethod: editPaymentMethod,
        date: editDate || editingExpense.date,
        note: editNote.trim(),
      });
      setEditingExpense(null);
    } catch {
      // Banner shows failure
    } finally {
      setSavingEdit(false);
    }
  };

  const openBudgetsModal = () => {
    setDraftMonthlyBudget(
      expenseSettings.monthlyBudgetPaise
        ? paiseToRupeesInput(expenseSettings.monthlyBudgetPaise)
        : ""
    );
    setDraftCategories(
      expenseSettings.categories.map((c) => ({
        id: c.id,
        name: c.name,
        budgetRupees: c.budgetPaise ? paiseToRupeesInput(c.budgetPaise) : "",
      }))
    );
    setNewCategoryName("");
    setBudgetError(null);
    setBudgetsOpen(true);
  };

  const handleAddCategoryDraft = () => {
    const res = createExpenseCategory(
      newCategoryName,
      draftCategories.map((c) => ({
        id: c.id,
        name: c.name,
        budgetPaise: null,
      }))
    );
    if (!res) return;
    if (res.isDuplicate) {
      setBudgetError(`Category "${res.category.name}" already exists.`);
      return;
    }
    if (draftCategories.length >= 40) {
      setBudgetError("Maximum of 40 categories reached.");
      return;
    }
    setBudgetError(null);
    setDraftCategories((prev) => [
      ...prev,
      { id: res.category.id, name: res.category.name, budgetRupees: "" },
    ]);
    setNewCategoryName("");
  };

  const handleSaveBudgets = async (e: React.FormEvent) => {
    e.preventDefault();
    let monthlyBudgetPaise: number | null = null;
    if (draftMonthlyBudget.trim()) {
      monthlyBudgetPaise = rupeesInputToPaise(draftMonthlyBudget);
      if (monthlyBudgetPaise === null) {
        setBudgetError("Invalid monthly budget amount.");
        return;
      }
    }

    const nextCategories: ExpenseCategory[] = [];
    for (const c of draftCategories) {
      const cleanName = c.name.trim();
      if (!cleanName) {
        setBudgetError("Category names cannot be empty.");
        return;
      }
      let catBudget: number | null = null;
      if (c.budgetRupees.trim()) {
        catBudget = rupeesInputToPaise(c.budgetRupees);
        if (catBudget === null) {
          setBudgetError(`Invalid budget for category "${cleanName}".`);
          return;
        }
      }
      nextCategories.push({
        id: c.id,
        name: cleanName.slice(0, 50),
        budgetPaise: catBudget,
      });
    }

    if (nextCategories.length === 0) {
      setBudgetError("Keep at least one category.");
      return;
    }

    setSavingBudgets(true);
    setBudgetError(null);
    try {
      await saveExpenseSettings({
        monthlyBudgetPaise,
        categories: nextCategories,
      });
      setBudgetsOpen(false);
    } catch {
      // Banner handles Firestore errors
    } finally {
      setSavingBudgets(false);
    }
  };

  const resetRecurrenceForm = () => {
    setEditingRecId(null);
    setRecAmount("");
    setRecCategoryId(expenseSettings.categories[0]?.id || "bills");
    setRecPayment("upi");
    setRecFrequency("monthly");
    setRecStartDate(todayKey);
    setRecNote("");
    setRecError(null);
  };

  const startEditRecurrence = (rec: (typeof expenseRecurrences)[number]) => {
    setEditingRecId(rec.id);
    setRecAmount(paiseToRupeesInput(rec.amountPaise));
    setRecCategoryId(rec.categoryId);
    setRecPayment(rec.paymentMethod);
    setRecFrequency(rec.frequency);
    setRecStartDate(rec.startDate);
    setRecNote(rec.note);
    setRecError(null);
    setSyncMessage(null);
  };

  const handleSaveRecurrence = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = rupeesInputToPaise(recAmount);
    if (paise === null) {
      setRecError("Enter a valid INR amount (e.g. 499).");
      return;
    }
    setSavingRec(true);
    setRecError(null);
    try {
      if (editingRecId) {
        await updateExpenseRecurrence(editingRecId, {
          amountPaise: paise,
          categoryId: recCategoryId,
          paymentMethod: recPayment,
          note: recNote.trim(),
          frequency: recFrequency,
          startDate: recStartDate || todayKey,
        });
        resetRecurrenceForm();
        setSyncMessage("Updated recurring rule.");
      } else {
        await addExpenseRecurrence({
          amountPaise: paise,
          categoryId: recCategoryId,
          paymentMethod: recPayment,
          note: recNote.trim(),
          frequency: recFrequency,
          startDate: recStartDate || todayKey,
          active: true,
        });
        setRecAmount("");
        setRecNote("");
        setSyncMessage("Saved recurring rule.");
      }
    } catch {
      // Banner shows failure
    } finally {
      setSavingRec(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageBanner
        title="Expense Log (INR)"
        subtitle="Track daily spending in paise-accurate INR with budgets, recurring entries, charts, and CSV export."
        icon={<Wallet className="h-4 w-4 shrink-0 text-[var(--tone-green)]" />}
        actions={
          <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:items-center">
            <button
              type="button"
              onClick={openBudgetsModal}
              className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40 sm:flex-initial"
            >
              <Settings2 className="h-3.5 w-3.5 text-[var(--tone-amber)]" />
              Budgets &amp; Categories
            </button>
            <button
              type="button"
              onClick={() => {
                resetRecurrenceForm();
                setSyncMessage(null);
                setRecurringOpen(true);
              }}
              className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-sky-500/40 sm:flex-initial"
            >
              <Repeat className="h-3.5 w-3.5 text-[var(--tone-sky)]" />
              Recurring ({expenseRecurrences.filter((r) => r.active).length})
            </button>
            <button
              type="button"
              disabled={expenses.length === 0}
              onClick={() => {
                const csv = exportExpensesToCsv(
                  filteredExpenses.length > 0 ? filteredExpenses : expenses,
                  expenseSettings.categories
                );
                triggerFileDownload(
                  `alan-expenses-${selectedMonth}.csv`,
                  csv,
                  "text/csv;charset=utf-8"
                );
              }}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40 disabled:opacity-50 sm:w-auto"
            >
              <Download className="h-3.5 w-3.5 text-[var(--tone-green)]" />
              Export CSV
            </button>
          </div>
        }
      />

      {/* Budget Warnings */}
      {summary.warnings.length > 0 && (
        <section
          aria-label="Budget alerts"
          className="space-y-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 sm:p-4"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--tone-amber)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Budget Alerts ({summary.warnings.length})</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {summary.warnings.map((w) => (
              <div
                key={`${w.scope}-${w.label}`}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                  w.level === "exceeded"
                    ? "border-rose-500/40 bg-rose-500/10 text-[var(--tone-rose)]"
                    : "border-amber-500/40 bg-[var(--bg-surface)] text-[var(--tone-amber)]"
                }`}
              >
                <span className="truncate font-semibold">
                  {w.level === "exceeded" ? "Exceeded: " : "Near limit: "}
                  {w.label}
                </span>
                <span className="shrink-0 font-mono-num font-bold">
                  {formatInrFromPaise(w.spentPaise, true)} /{" "}
                  {formatInrFromPaise(w.budgetPaise, true)} ({w.percent}%)
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick Add Spend Form */}
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-semibold">Quick Add Spending (₹)</h2>
        <form onSubmit={handleQuickAdd} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="exp-amount"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Amount (INR ₹) *
              </label>
              <input
                id="exp-amount"
                type="text"
                inputMode="decimal"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="e.g. 240 or 99.50"
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="exp-category"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Category
              </label>
              <ExpenseCategorySelect
                id="exp-category"
                value={categoryId}
                categories={expenseSettings.categories}
                onChange={setCategoryId}
                onAddCategory={(name) => addExpenseCategory(name)}
              />
            </div>

            <div>
              <label
                htmlFor="exp-date"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Date
              </label>
              <input
                id="exp-date"
                type="date"
                required
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value || todayKey)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Payment Mode
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {PAYMENT_OPTIONS.map(({ id, label, Icon }) => {
                  const active = paymentMethod === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPaymentMethod(id)}
                      aria-pressed={active}
                      className={`flex min-h-[38px] items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "border-emerald-500/60 bg-emerald-500/15 text-[var(--tone-green)]"
                          : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              aria-label="Expense note"
              maxLength={300}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Optional note (e.g. Lunch, Metro card, Cloud bill)"
              className="flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={adding}
              className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {adding ? "Saving..." : "Add Expense"}
            </button>
          </div>
          {quickError && (
            <p className="text-xs text-[var(--tone-rose)]">{quickError}</p>
          )}
        </form>
      </section>

      {/* Month Switcher + Summary KPIs */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedMonth((m) => shiftMonthKey(m, -1));
                setSelectedDayFilter(null);
              }}
              aria-label="Previous month"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-emerald-500/40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="min-w-[140px] text-center text-sm font-bold">
              {formatMonthLabel(selectedMonth)}
            </h2>
            <button
              type="button"
              onClick={() => {
                setSelectedMonth((m) => shiftMonthKey(m, 1));
                setSelectedDayFilter(null);
              }}
              aria-label="Next month"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-emerald-500/40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <input
            type="month"
            aria-label="Select month"
            value={selectedMonth}
            onChange={(e) => {
              if (e.target.value) {
                setSelectedMonth(e.target.value);
                setSelectedDayFilter(null);
              }
            }}
            className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono-num text-xs text-[var(--text-primary)]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
            <p className="text-[11px] text-[var(--text-secondary)]">
              Total Spent
            </p>
            <p className="mt-1 font-mono-num text-base font-bold text-[var(--text-primary)] sm:text-lg">
              {formatInrFromPaise(summary.totalSpentPaise)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
            <p className="text-[11px] text-[var(--text-secondary)]">
              Monthly Budget
            </p>
            <p
              className={`mt-1 font-mono-num text-base font-bold sm:text-lg ${
                summary.monthlyWarning === "exceeded"
                  ? "text-[var(--tone-rose)]"
                  : summary.monthlyWarning === "approaching"
                  ? "text-[var(--tone-amber)]"
                  : "text-[var(--tone-green)]"
              }`}
            >
              {summary.monthlyBudgetPaise
                ? `${summary.monthlyBudgetPercent}% used`
                : "No limit"}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
            <p className="text-[11px] text-[var(--text-secondary)]">Entries</p>
            <p className="mt-1 font-mono-num text-base font-bold text-[var(--tone-sky)] sm:text-lg">
              {summary.expenseCount}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
            <p className="text-[11px] text-[var(--text-secondary)]">
              UPI / Cash / Card
            </p>
            <p className="mt-1 truncate font-mono-num text-[11px] font-semibold text-[var(--text-primary)]">
              {formatInrFromPaise(summary.paymentTotalsPaise.upi, true)} ·{" "}
              {formatInrFromPaise(summary.paymentTotalsPaise.cash, true)} ·{" "}
              {formatInrFromPaise(summary.paymentTotalsPaise.card, true)}
            </p>
          </div>
        </div>

        {/* Monthly Charts: Daily Bar Chart + Category Breakdown */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold">Daily Spending</span>
              {selectedDayFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedDayFilter(null)}
                  className="text-[11px] text-[var(--tone-sky)] hover:underline"
                >
                  Clear day ({selectedDayFilter})
                </button>
              )}
            </div>
            <div
              className="flex h-28 items-end gap-[2px] pt-2"
              role="img"
              aria-label={`Daily spending bar chart for ${selectedMonth}`}
            >
              {summary.dailySpendPaise.map((d) => {
                const heightPct =
                  d.spentPaise > 0
                    ? Math.max(8, Math.round((d.spentPaise / maxDailySpend) * 100))
                    : 2;
                const active = selectedDayFilter === d.dateKey;
                return (
                  <button
                    key={d.dateKey}
                    type="button"
                    onClick={() =>
                      setSelectedDayFilter((prev) =>
                        prev === d.dateKey ? null : d.dateKey
                      )
                    }
                    title={`${d.dateKey}: ${formatInrFromPaise(d.spentPaise)}`}
                    aria-label={`${d.dateKey}: ${formatInrFromPaise(d.spentPaise)}`}
                    className="group flex h-full flex-1 flex-col items-center justify-end focus:outline-none"
                  >
                    <span
                      className={`w-full rounded-t-[2px] transition-all ${
                        active
                          ? "bg-sky-400"
                          : d.spentPaise > 0
                          ? "bg-emerald-500/80 group-hover:bg-emerald-400"
                          : "bg-[var(--bg-subtle)]"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </button>
                );
              })}
            </div>
            <div className="mt-1 flex justify-between font-mono-num text-[10px] text-[var(--text-secondary)]">
              <span>1</span>
              <span>15</span>
              <span>{summary.daysInMonth}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5">
            <h3 className="mb-2 text-xs font-semibold">
              By Category &amp; Budgets
            </h3>
            <div className="space-y-2">
              {summary.categoryBreakdown
                .filter((c) => c.spentPaise > 0 || c.budgetPaise !== null)
                .slice(0, 6)
                .map((c) => {
                  const pct =
                    c.budgetPercent !== null
                      ? Math.min(100, c.budgetPercent)
                      : c.sharePercent;
                  const barClass =
                    c.warning === "exceeded"
                      ? "bg-rose-500"
                      : c.warning === "approaching"
                      ? "bg-amber-500"
                      : "bg-emerald-500";
                  return (
                    <div key={c.categoryId} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          {c.categoryName}
                        </span>
                        <span className="shrink-0 font-mono-num text-[11px] text-[var(--text-secondary)]">
                          {formatInrFromPaise(c.spentPaise, true)}
                          {c.budgetPaise
                            ? ` / ${formatInrFromPaise(c.budgetPaise, true)} (${c.budgetPercent}%)`
                            : ` (${c.sharePercent}%)`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                        <div
                          className={`h-full rounded-full ${barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              {summary.categoryBreakdown.every(
                (c) => c.spentPaise === 0 && c.budgetPaise === null
              ) && (
                <p className="text-xs text-[var(--text-secondary)]">
                  No spending recorded in {selectedMonth} yet.
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Filters + Expense Ledger */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="text"
              aria-label="Filter expenses by note or category"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes or categories..."
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)]"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[34px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs"
            >
              <option value="all">All categories</option>
              {expenseSettings.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by payment method"
              value={paymentFilter}
              onChange={(e) =>
                setPaymentFilter(
                  e.target.value as "all" | ExpensePaymentMethod
                )
              }
              className="min-h-[34px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs"
            >
              <option value="all">All methods</option>
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
            </select>
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
            No expenses match the active filters in {selectedMonth}.
          </p>
        ) : (
          <div className="space-y-2">
            {filteredExpenses.map((exp) => (
              <div
                key={exp.id}
                className="flex flex-col gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                      {formatInrFromPaise(exp.amountPaise)}
                    </span>
                    <span className="rounded-md bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-primary)]">
                      {categoryNameMap.get(exp.categoryId) || exp.categoryId}
                    </span>
                    <span className="rounded-md border border-[var(--border-default)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--tone-sky)]">
                      {exp.paymentMethod}
                    </span>
                    {exp.recurringTemplateId && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-[var(--tone-green)]">
                        <Repeat className="h-2.5 w-2.5" />
                        Recurring
                      </span>
                    )}
                    <span className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                      {formatShortDate(exp.date)}
                    </span>
                  </div>
                  {exp.note && (
                    <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">
                      {exp.note}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(exp)}
                    aria-label={`Edit expense ${formatInrFromPaise(exp.amountPaise)}`}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteExpense(exp.id).catch(() => {})}
                    aria-label={`Delete expense ${formatInrFromPaise(exp.amountPaise)}`}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Edit Expense Modal */}
      <ModalDialog
        open={editingExpense !== null}
        onClose={() => setEditingExpense(null)}
        title="Edit Expense"
      >
        <form onSubmit={handleSaveEdit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-exp-amt"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Amount (INR ₹) *
              </label>
              <input
                id="edit-exp-amt"
                type="text"
                inputMode="decimal"
                required
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="edit-exp-date"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Date
              </label>
              <input
                id="edit-exp-date"
                type="date"
                required
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-exp-cat"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Category
              </label>
              <ExpenseCategorySelect
                id="edit-exp-cat"
                value={editCategoryId}
                categories={expenseSettings.categories}
                onChange={setEditCategoryId}
                onAddCategory={(name) => addExpenseCategory(name)}
              />
            </div>
            <div>
              <label
                htmlFor="edit-exp-pm"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Payment Method
              </label>
              <select
                id="edit-exp-pm"
                value={editPaymentMethod}
                onChange={(e) =>
                  setEditPaymentMethod(e.target.value as ExpensePaymentMethod)
                }
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-exp-note"
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Note
            </label>
            <input
              id="edit-exp-note"
              type="text"
              maxLength={300}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
            />
          </div>

          {editError && (
            <p className="text-xs text-[var(--tone-rose)]">{editError}</p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditingExpense(null)}
              className="rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {savingEdit ? "Saving..." : "Save (Undoable)"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Budgets & Editable Categories Modal */}
      <ModalDialog
        open={budgetsOpen}
        onClose={() => setBudgetsOpen(false)}
        title="Budgets & Editable Categories (INR)"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveBudgets} className="space-y-4">
          <div>
            <label
              htmlFor="monthly-budget-inr"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Overall Monthly Budget (₹, optional)
            </label>
            <input
              id="monthly-budget-inr"
              type="text"
              inputMode="decimal"
              value={draftMonthlyBudget}
              onChange={(e) => setDraftMonthlyBudget(e.target.value)}
              placeholder="e.g. 25000"
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              Categories &amp; Per-Category Monthly Budgets (₹)
            </span>
            {draftCategories.map((cat, idx) => (
              <div
                key={cat.id}
                className="grid grid-cols-[1fr_110px_auto] items-center gap-2"
              >
                <input
                  type="text"
                  aria-label={`Category ${idx + 1} name`}
                  maxLength={50}
                  value={cat.name}
                  onChange={(e) =>
                    setDraftCategories((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item
                      )
                    )
                  }
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`${cat.name} budget in INR`}
                  value={cat.budgetRupees}
                  onChange={(e) =>
                    setDraftCategories((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, budgetRupees: e.target.value }
                          : item
                      )
                    )
                  }
                  placeholder="No limit"
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono-num text-xs"
                />
                <button
                  type="button"
                  disabled={draftCategories.length <= 1}
                  onClick={() =>
                    setDraftCategories((prev) =>
                      prev.filter((_, i) => i !== idx)
                    )
                  }
                  aria-label={`Remove ${cat.name}`}
                  className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[var(--tone-rose)] disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            <div className="flex gap-2 pt-1">
              <input
                type="text"
                aria-label="New category name"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCategoryDraft();
                  }
                }}
                placeholder="Add new category..."
                className="flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleAddCategoryDraft}
                className="rounded-lg border border-[var(--border-default)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                Add Category
              </button>
            </div>
          </div>

          {budgetError && (
            <p className="text-xs text-[var(--tone-rose)]">{budgetError}</p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setBudgetsOpen(false)}
              className="rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingBudgets}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {savingBudgets ? "Saving..." : "Save Budgets"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Recurring Expenses Modal */}
      <ModalDialog
        open={recurringOpen}
        onClose={() => {
          setRecurringOpen(false);
          resetRecurrenceForm();
        }}
        title="Recurring Expenses (Duplicate-Safe)"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
            <span className="text-[var(--text-secondary)]">
              Uses deterministic occurrence IDs so reloads never duplicate entries.
            </span>
            <button
              type="button"
              onClick={async () => {
                const count = await syncRecurringExpenses();
                setSyncMessage(
                  count > 0
                    ? `Created ${count} due recurring expense(s).`
                    : "All recurring expenses are already up to date."
                );
              }}
              className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium hover:border-emerald-500/40"
            >
              Sync Due Now
            </button>
          </div>
          {syncMessage && (
            <p className="text-xs text-[var(--tone-green)]">{syncMessage}</p>
          )}

          <form
            onSubmit={handleSaveRecurrence}
            className={`space-y-3 rounded-xl border p-3 ${
              editingRecId
                ? "border-emerald-500/50 bg-[var(--bg-canvas)]"
                : "border-[var(--border-default)] bg-[var(--bg-canvas)]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="block text-xs font-semibold">
                {editingRecId
                  ? "Edit Recurring Expense Rule"
                  : "Add Recurring Expense Rule"}
              </span>
              {editingRecId && (
                <button
                  type="button"
                  onClick={resetRecurrenceForm}
                  className="text-[11px] font-medium text-[var(--text-secondary)] underline hover:text-[var(--text-primary)]"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                inputMode="decimal"
                aria-label="Recurring amount in INR"
                required
                value={recAmount}
                onChange={(e) => setRecAmount(e.target.value)}
                placeholder="Amount ₹ (e.g. 699)"
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-num text-xs"
              />
              <ExpenseCategorySelect
                ariaLabel="Recurring category"
                value={recCategoryId}
                categories={expenseSettings.categories}
                onChange={setRecCategoryId}
                onAddCategory={(name) => addExpenseCategory(name)}
                compact
                selectClassName="min-w-0 flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
              />
              <select
                aria-label="Recurring payment method"
                value={recPayment}
                onChange={(e) =>
                  setRecPayment(e.target.value as ExpensePaymentMethod)
                }
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
              </select>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[130px_140px_1fr]">
              <select
                aria-label="Recurring frequency"
                value={recFrequency}
                onChange={(e) =>
                  setRecFrequency(e.target.value as ExpenseRecurrenceFrequency)
                }
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              >
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
                <option value="daily">Daily</option>
              </select>
              <input
                type="date"
                aria-label="Recurring start date"
                required
                value={recStartDate}
                onChange={(e) => setRecStartDate(e.target.value || todayKey)}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-num text-xs"
              />
              <input
                type="text"
                aria-label="Recurring note"
                maxLength={300}
                value={recNote}
                onChange={(e) => setRecNote(e.target.value)}
                placeholder="Note (e.g. Broadband / Rent)"
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              />
            </div>
            {recError && (
              <p className="text-xs text-[var(--tone-rose)]">{recError}</p>
            )}
            <div className="flex justify-end gap-2">
              {editingRecId && (
                <button
                  type="button"
                  onClick={resetRecurrenceForm}
                  className="rounded-xl border border-[var(--border-default)] px-3.5 py-1.5 text-xs font-medium"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={savingRec}
                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                {savingRec
                  ? "Saving..."
                  : editingRecId
                  ? "Update Rule"
                  : "Save Rule"}
              </button>
            </div>
          </form>

          {expenseRecurrences.length === 0 ? (
            <p className="text-center text-xs text-[var(--text-secondary)]">
              No recurring rules configured.
            </p>
          ) : (
            <div className="space-y-2">
              {expenseRecurrences.map((rec) => {
                const isEditingThis = editingRecId === rec.id;
                return (
                  <div
                    key={rec.id}
                    className={`flex flex-col gap-2 rounded-xl border px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between ${
                      isEditingThis
                        ? "border-emerald-500/60 bg-emerald-500/5"
                        : "border-[var(--border-default)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                        <span className="font-mono-num">
                          {formatInrFromPaise(rec.amountPaise)}
                        </span>
                        <span>
                          · {categoryNameMap.get(rec.categoryId) || rec.categoryId}{" "}
                          ({rec.frequency})
                        </span>
                        <span className="rounded border border-[var(--border-default)] px-1 py-0.5 text-[10px] font-semibold uppercase text-[var(--tone-sky)]">
                          {rec.paymentMethod}
                        </span>
                        {!rec.active && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-[var(--tone-amber)]">
                            Paused
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {rec.note || "Recurring spend"} · Starts {rec.startDate}
                        {rec.lastGeneratedDate
                          ? ` · Synced through ${rec.lastGeneratedDate}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => startEditRecurrence(rec)}
                        aria-label="Edit recurring rule"
                        title="Edit recurring rule"
                        className="rounded-lg border border-[var(--border-default)] p-1.5 text-[var(--text-secondary)] hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateExpenseRecurrence(rec.id, {
                            active: !rec.active,
                          }).catch(() => {})
                        }
                        aria-label={rec.active ? "Pause rule" : "Resume rule"}
                        title={rec.active ? "Pause rule" : "Resume rule"}
                        className="rounded-lg border border-[var(--border-default)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        {rec.active ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5 text-[var(--tone-green)]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingRecId === rec.id) {
                            resetRecurrenceForm();
                          }
                          deleteExpenseRecurrence(rec.id).catch(() => {});
                        }}
                        aria-label="Delete recurring rule"
                        title="Delete recurring rule"
                        className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ModalDialog>
    </div>
  );
}
