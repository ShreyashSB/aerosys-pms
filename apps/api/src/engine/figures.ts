// Copied from apps/web/src/domain/figures.ts by `pnpm --filter @aerosys/api sync:engine`. Edit the web file, not this one.
/**
 * The project figures each role may see. With the live API these are worked
 * out on the server (apps/api/src/engine is a copy of this folder), so a role
 * never receives the cost lines, rates or bills behind them; in the offline
 * demo the browser runs the same code on its own data.
 *
 * Four levels, from the client's role document and Shreyash's changes to it:
 * - "full"   (Admin): every figure and the whole cost breakdown.
 * - "totals" (Lead): revenue, total cost, billed to date and profit or loss per
 *   project, but no cost heads, rates, budget or expense lines.
 * - "people" (HR): the people costs in rupees (wages, DA, incentives and other
 *   allowances, expenses), but a project's total cost and revenue only as its
 *   share of the whole portfolio, in %.
 * - "none"   (Site Lead, Accounts): progress, schedule and man-days only.
 */
import type { AppSettings, Project } from "./models.js";
import { addDays, daysBetween, minDate } from "./dates.js";
import { overallHealth, type Health } from "./health.js";
import { computeProjectPerformance, type CostHeads, type PerformanceIndex, type ProjectPerformance } from "./performance.js";

export type FinanceLevel = "full" | "totals" | "people" | "none";

export interface WeekPoint {
  /** Last day of the week (ISO date). */
  date: string;
  /** Portfolio earned value and total cost, cumulative up to `date`. */
  earned: number;
  cost: number;
  /** What changed during this week: earned value added (money in) and cost added (money out), and the difference. */
  in: number;
  out: number;
  net: number;
}

export interface SeriesPoint {
  date: string;
  earnedValue: number;
  cost: number;
  consumedMd: number;
  plannedMd: number;
  progress: number;
  expected: number;
}

export interface Figures {
  level: FinanceLevel;
  /** Keyed by project id; only the projects the person can see. */
  perf: Record<string, ProjectPerformance>;
  health: Record<string, Health>;
  /** Portfolio money in and out by week; empty below "totals". */
  weekly: WeekPoint[];
  /** Each project's share of the projects shown, in % (each adds up to 100); null unless asked for. */
  shares: Shares | null;
  /** Budget left on each project (Admin, Lead and Site Lead); null for roles that may not see it. Missing on older servers. */
  budgets?: Record<string, BudgetLeft> | null;
}

/** A project's allotted expenses budget against the expenses recorded to date, as shown in project health. */
export interface BudgetLeft {
  /** Allotted expenses budget, as set by Admin on the project. 0 when none was set. */
  budget: number;
  /** Expenses recorded to date. */
  spent: number;
  /** budget − spent; below 0 when over budget. */
  left: number;
  /** spent ÷ budget in % (0 when there is no budget). */
  usedPct: number;
}

export function budgetLeft(budget: number, spent: number): BudgetLeft {
  return { budget: Math.round(budget), spent: Math.round(spent), left: Math.round(budget - spent), usedPct: budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0 };
}

export interface Shares {
  /** Of the manpower cost (wages). */
  manpower: Record<string, number>;
  /** Of the total cost to date. */
  cost: Record<string, number>;
  /** Of the revenue earned to date. */
  revenue: Record<string, number>;
}

const ZERO_COSTS: CostHeads = { wages: 0, expenses: 0, instruments: 0, operational: 0, bills: 0, da: 0, allowances: 0, misc: 0, other: 0, total: 0 };

/** Takes out what a level may not see. Numbers are set to 0 rather than removed, so every screen keeps one shape. */
export function shapePerformance(p: ProjectPerformance, level: FinanceLevel): ProjectPerformance {
  if (level === "full") return p;
  const totals: ProjectPerformance = {
    ...p,
    operationCostPct: 0,
    daPerDay: 0,
    daByEmployee: p.daByEmployee.map((d) => ({ ...d, amount: 0 })),
    byEmployee: p.byEmployee.map((e) => ({ ...e, wages: 0 })),
    allottedExpenses: 0,
    consumedExpenses: 0,
    plannedExpensesToDate: 0,
    expenseUtilisation: 0,
    costs: { ...ZERO_COSTS, total: p.costs.total },
    allowancesByType: { incentive: 0, accommodation: 0, travel: 0, electricity: 0 },
    miscPct: 0,
    budget: 0,
    budgetUtilisation: 0,
  };
  if (level === "totals") return totals;
  const none: ProjectPerformance = {
    ...totals,
    contractValue: 0,
    boqValue: 0,
    executedValue: 0,
    currentPeriodValue: 0,
    earnedValue: 0,
    ppi: 0,
    runningPpi: 0,
    ppiVariance: 0,
    ppiVariancePct: 0,
    costs: ZERO_COSTS,
    contribution: 0,
    invoicedToDate: 0,
    remainingCost: 0,
    finalCost: 0,
    finalProfit: 0,
    finalMarginPct: 0,
  };
  if (level === "none") return { ...none, daByEmployee: none.daByEmployee.map((d) => ({ ...d, amount: 0 })), byEmployee: none.byEmployee.map((e) => ({ ...e, wages: 0 })) };
  // People: wages, DA, allowances and expenses in rupees; no total, so the project's cost stays a share.
  return {
    ...none,
    daPerDay: p.daPerDay,
    daByEmployee: p.daByEmployee,
    byEmployee: p.byEmployee,
    consumedExpenses: p.consumedExpenses,
    costs: { ...ZERO_COSTS, wages: p.costs.wages, da: p.costs.da, allowances: p.costs.allowances, expenses: p.costs.expenses },
    allowancesByType: p.allowancesByType,
  };
}

export function shapeSeries(points: SeriesPoint[], level: FinanceLevel): SeriesPoint[] {
  return level === "none" || level === "people" ? points.map((s) => ({ ...s, earnedValue: 0, cost: 0 })) : points;
}

/** The project as a level sees it: money fields blanked below "totals", budget fields below "full". */
export function shapeProject(p: Project, level: FinanceLevel): Project {
  if (level === "full") return p;
  const budgetless = { ...p, estimatedCost: 0, allottedExpenses: 0, operationalCostPerManDay: 0, miscPct: 0 };
  return level === "totals" ? budgetless : { ...budgetless, contractValue: 0 };
}

/** Each project's share of the total, in % to one decimal. */
function sharesOf(values: Record<string, number>): Record<string, number> {
  const total = Object.values(values).reduce((s, v) => s + v, 0);
  return Object.fromEntries(Object.entries(values).map(([id, v]) => [id, total > 0 ? Math.round((v / total) * 1000) / 10 : 0]));
}

/** Week-by-week portfolio series for the dashboard trend charts, from the same engine as every other figure. */
export function weeklySeries(projects: Project[], index: PerformanceIndex, settings: AppSettings, today: string, weeks = 13): WeekPoint[] {
  const live = projects.filter((p) => p.status !== "archived");
  const ends = Array.from({ length: weeks + 1 }, (_, i) => addDays(today, -7 * (weeks - i)));
  const cumulative = ends.map((asOf) => {
    let earned = 0;
    let cost = 0;
    for (const p of live) {
      if (asOf < p.startDate) continue;
      const f = computeProjectPerformance(p, index, settings, asOf);
      earned += f.earnedValue;
      cost += f.costs.total;
    }
    return { date: asOf, earned, cost };
  });
  return cumulative.slice(1).map((c, i) => {
    const prev = cumulative[i]!;
    const inn = Math.max(0, c.earned - prev.earned);
    const out = Math.max(0, c.cost - prev.cost);
    return { date: c.date, earned: Math.round(c.earned), cost: Math.round(c.cost), in: Math.round(inn), out: Math.round(out), net: Math.round(inn - out) };
  });
}

/** Weekly points over a project's life (earned value vs cost, man-days plan vs actual, progress vs plan). */
export function projectSeries(project: Project, idx: PerformanceIndex, settings: AppSettings, today: string, points = 16): SeriesPoint[] {
  const end = minDate(project.status === "completed" ? project.endDate : today, today);
  const span = daysBetween(project.startDate, end);
  if (span <= 0) return [];
  const out: SeriesPoint[] = [];
  for (let i = 1; i <= points; i++) {
    const asOf = addDays(project.startDate, Math.round((span * i) / points));
    const p = computeProjectPerformance(project, idx, settings, asOf);
    out.push({
      date: asOf,
      earnedValue: Math.round(p.earnedValue),
      cost: Math.round(p.costs.total),
      consumedMd: Math.round(p.consumedManDays),
      plannedMd: Math.round(p.plannedManDaysToDate),
      progress: Math.round(p.progress * 1000) / 10,
      expected: Math.round(p.expectedProgress * 1000) / 10,
    });
  }
  return out;
}

/**
 * Every figure for the given projects, cut down to a level.
 * `projects` must carry their real values (contract value, budget): the figures are worked out in full and only then
 * shaped. Health for a role without finance uses only progress and man-day signals.
 */
export function computeFigures(
  projects: Project[],
  index: PerformanceIndex,
  settings: AppSettings,
  opts: { level: FinanceLevel; shares: boolean; today: string; budgets?: boolean },
): Figures {
  const perf: Record<string, ProjectPerformance> = {};
  const health: Record<string, Health> = {};
  const budgets: Record<string, BudgetLeft> = {};
  const raw = { manpower: {} as Record<string, number>, cost: {} as Record<string, number>, revenue: {} as Record<string, number> };
  for (const project of projects) {
    const f = computeProjectPerformance(project, index, settings, opts.today);
    perf[project.id] = shapePerformance(f, opts.level);
    health[project.id] = overallHealth(f, shapeProject(project, opts.level), settings);
    if (opts.budgets) budgets[project.id] = budgetLeft(project.allottedExpenses, f.consumedExpenses);
    if (project.status === "archived") continue;
    raw.manpower[project.id] = f.costs.wages;
    raw.cost[project.id] = f.costs.total;
    raw.revenue[project.id] = f.earnedValue;
  }
  const shares = opts.shares ? { manpower: sharesOf(raw.manpower), cost: sharesOf(raw.cost), revenue: sharesOf(raw.revenue) } : null;
  const weekly = opts.level === "full" || opts.level === "totals" ? weeklySeries(projects, index, settings, opts.today) : [];
  return { level: opts.level, perf, health, weekly, shares, budgets: opts.budgets ? budgets : null };
}
