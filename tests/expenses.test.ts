import { describe, expect, it } from "vitest";
import {
  computeDueRecurringExpenses,
  computeMonthlyExpenseSummary,
  createDefaultExpenseSettings,
  createExpenseCategory,
  exportExpensesToCsv,
  formatInrFromPaise,
  paiseToRupeesInput,
  rupeesInputToPaise,
} from "@/lib/expenses";
import { expenseSchema } from "@/lib/schemas";
import { Expense, ExpenseRecurrence } from "@/types/tracker";

describe("expense log INR integer paise, recurring deduplication, budgets & CSV", () => {
  it("converts decimal INR inputs into exact integer paise without float drift", () => {
    expect(rupeesInputToPaise("19.99")).toBe(1999);
    expect(rupeesInputToPaise("₹1,250.50")).toBe(125050);
    expect(rupeesInputToPaise("500")).toBe(50000);
    expect(rupeesInputToPaise("0")).toBeNull();
    expect(rupeesInputToPaise("-10")).toBeNull();
    expect(rupeesInputToPaise("12.345")).toBeNull();
    expect(rupeesInputToPaise("abc")).toBeNull();

    expect(paiseToRupeesInput(1999)).toBe("19.99");
    expect(paiseToRupeesInput(50000)).toBe("500");
    expect(formatInrFromPaise(125050)).toContain("1,250.50");
  });

  it("rejects sensitive card/bank account number fields in strict expense schema", () => {
    const res = expenseSchema.safeParse({
      id: "e1",
      schemaVersion: 2,
      amountPaise: 50000,
      categoryId: "food",
      paymentMethod: "card",
      date: "2027-01-10",
      note: "Dinner",
      cardNumber: "4111",
      createdAt: "2027-01-10T10:00:00.000Z",
      updatedAt: "2027-01-10T10:00:00.000Z",
    });
    expect(res.success).toBe(false);
  });

  it("materializes recurring expenses without duplicates across repeated syncs or deletions", () => {
    const tpl: ExpenseRecurrence = {
      id: "rec1",
      schemaVersion: 2,
      amountPaise: 79900,
      categoryId: "bills",
      paymentMethod: "upi",
      note: "Fiber broadband",
      frequency: "monthly",
      startDate: "2027-01-31",
      lastGeneratedDate: null,
      active: true,
      createdAt: "2027-01-01T00:00:00Z",
      updatedAt: "2027-01-01T00:00:00Z",
    };

    const plan1 = computeDueRecurringExpenses(
      [tpl],
      [],
      "2027-03-05",
      "2027-03-05T10:00:00Z"
    );
    expect(plan1.expensesToCreate.map((x) => x.data.date)).toEqual([
      "2027-01-31",
      "2027-02-28",
    ]);
    expect(plan1.templateUpdates).toEqual([
      { id: "rec1", lastGeneratedDate: "2027-02-28" },
    ]);

    const createdDocs: Expense[] = plan1.expensesToCreate.map((x) => ({
      id: x.id,
      ...x.data,
    }));
    const updatedTpl: ExpenseRecurrence = {
      ...tpl,
      lastGeneratedDate: "2027-02-28",
    };

    // Re-running with synced template produces zero entries
    const plan2 = computeDueRecurringExpenses(
      [updatedTpl],
      createdDocs,
      "2027-03-05"
    );
    expect(plan2.expensesToCreate).toHaveLength(0);

    // Even if user deleted Jan entry manually, lastGeneratedDate prevents re-creating past occurrences
    const planAfterDelete = computeDueRecurringExpenses(
      [updatedTpl],
      createdDocs.slice(1),
      "2027-03-05"
    );
    expect(planAfterDelete.expensesToCreate).toHaveLength(0);

    // Even if template update was lagged, existing deterministic IDs prevent duplicates
    const planWithExistingIds = computeDueRecurringExpenses(
      [tpl],
      createdDocs,
      "2027-03-05"
    );
    expect(planWithExistingIds.expensesToCreate).toHaveLength(0);
  });

  it("computes monthly totals, category/monthly budget warnings, and RFC-4180 CSV", () => {
    const settings = createDefaultExpenseSettings("2027-01-01T00:00:00Z");
    settings.monthlyBudgetPaise = 100000; // ₹1,000.00
    settings.categories = settings.categories.map((c) =>
      c.id === "food" ? { ...c, budgetPaise: 50000 } : c
    );

    const list: Expense[] = [
      {
        id: "e1",
        schemaVersion: 2,
        amountPaise: 55000,
        categoryId: "food",
        paymentMethod: "upi",
        date: "2027-01-05",
        note: 'Team lunch, "South India"',
        createdAt: "2027-01-05T12:00:00Z",
        updatedAt: "2027-01-05T12:00:00Z",
      },
      {
        id: "e2",
        schemaVersion: 2,
        amountPaise: 30000,
        categoryId: "transport",
        paymentMethod: "cash",
        date: "2027-01-12",
        note: "Metro pass",
        createdAt: "2027-01-12T09:00:00Z",
        updatedAt: "2027-01-12T09:00:00Z",
      },
    ];

    const summary = computeMonthlyExpenseSummary(list, settings, "2027-01");
    expect(summary.totalSpentPaise).toBe(85000);
    expect(summary.monthlyWarning).toBe("approaching"); // 85% >= 80%
    expect(
      summary.categoryBreakdown.find((c) => c.categoryId === "food")?.warning
    ).toBe("exceeded"); // 55000 >= 50000
    expect(summary.paymentTotalsPaise.upi).toBe(55000);
    expect(summary.paymentTotalsPaise.cash).toBe(30000);

    const csv = exportExpensesToCsv(list, settings.categories);
    expect(csv).toContain("550.00,55000,Food & Dining,UPI");
    expect(csv).toContain('"Team lunch, ""South India"""');
  });

  it("creates clean slug categories, deduplicates case-insensitively, and handles ID collisions", () => {
    const initial = createDefaultExpenseSettings("2027-01-01T00:00:00Z").categories;

    // Empty / whitespace rejected
    expect(createExpenseCategory("   ", initial)).toBeNull();

    // Case-insensitive duplicate returns existing category without duplicating
    const dup = createExpenseCategory("  food & dining ", initial);
    expect(dup).not.toBeNull();
    expect(dup?.isDuplicate).toBe(true);
    expect(dup?.category.id).toBe("food");

    // Brand new category gets clean slug and optional budget
    const created = createExpenseCategory("Subscriptions & Cloud", initial, 150000);
    expect(created).not.toBeNull();
    expect(created?.isDuplicate).toBe(false);
    expect(created?.category).toEqual({
      id: "subscriptions-cloud",
      name: "Subscriptions & Cloud",
      budgetPaise: 150000,
    });

    // Collision on slug ID suffixing (e.g., symbol-only vs explicit id overlap)
    const withSub = [...initial, { id: "travel", name: "Daily Travel", budgetPaise: null }];
    const collided = createExpenseCategory("Travel", withSub);
    expect(collided?.isDuplicate).toBe(false);
    expect(collided?.category.id).toBe("travel-2");
    expect(collided?.category.name).toBe("Travel");
  });
});
