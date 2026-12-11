// Copied from apps/web/src/domain/assumptions.ts by `pnpm --filter @aerosys/api sync:engine`. Edit the web file, not this one.
/**
 * ════════════════════════════════════════════════════════════════════════
 *  BUSINESS FORMULAS & ASSUMPTIONS — the single place to change them.
 * ════════════════════════════════════════════════════════════════════════
 *
 * Several definitions are still to be confirmed by Aerosys HVAC. Every such
 * rule is implemented ONCE here (or read from Settings) and marked
 * `DEMO ASSUMPTION`. Components never re-implement these formulas; they read
 * results from `performance.ts` and explanations from `explain.ts`.
 */
import { daysBetween } from "./dates.js";
import type { AppSettings, AttendanceStatus, IdleReason, Instrument, ProjectCostType, ProjectionMethod } from "./models.js";

// ---------------------------------------------------------------- man-days

/** Man-days consumed by one attendance entry, by status. */
export const MAN_DAY_WEIGHT: Record<AttendanceStatus, number> = {
  on_site: 1,
  off_site: 1, // working for the project away from site (office, vendor visit…)
  idle: 1, // present and paid but unable to work – consumed AND counted as idle
  weekly_off: 0,
  holiday: 0,
  leave: 0,
};

export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  on_site: "On-Site Working",
  off_site: "Off-Site",
  idle: "Idle",
  weekly_off: "Weekly Off",
  holiday: "National Holiday",
  leave: "Leave",
};

export const IDLE_REASONS: IdleReason[] = [
  "Site not ready",
  "Material unavailable",
  "Client dependency",
  "Equipment unavailable",
  "Approval pending",
  "Design issue",
  "Weather",
  "Other",
];

/**
 * Idle man-days for one attendance entry.
 * Idle Days = Σ idle person-days (5 people idle for 2 days = 10 idle days).
 * Partial idle time is recorded in man-hours and converted with the
 * configurable `hoursPerManDay` setting (never hardcoded to 8 or 9).
 */
export function idleManDays(status: AttendanceStatus, idleHours: number, hoursPerManDay: number) {
  if (status === "idle") return MAN_DAY_WEIGHT.idle;
  if (MAN_DAY_WEIGHT[status] === 0 || !idleHours) return 0;
  return Math.min(1, idleHours / Math.max(1, hoursPerManDay));
}

// ---------------------------------------------------------------- PPI

/**
 * PPI (Performance / Productivity Index) — monetary value per man-day.
 * WORKING HYPOTHESIS (to be confirmed): PPI = Work Order Value ÷ Allotted Man-Days
 */
export function ppi(contractValue: number, allottedManDays: number) {
  return allottedManDays > 0 ? contractValue / allottedManDays : 0;
}

/**
 * Running PPI — value realised per man-day actually consumed.
 * DEMO ASSUMPTION: Running PPI = Earned Value ÷ Consumed Man-Days
 */
export function runningPpi(earned: number, consumedManDays: number) {
  return consumedManDays > 0 ? earned / consumedManDays : 0;
}

// ---------------------------------------------------------------- progress

/**
 * Progress is value-weighted execution against the Annexure / BOQ:
 *   Progress = Executed Value ÷ Total BOQ Value
 * (not an average of item percentages).
 */
export function progressFromBoq(executedValue: number, boqValue: number) {
  return boqValue > 0 ? Math.min(1, executedValue / boqValue) : 0;
}

/** Earned Value = Work Order Value × Progress */
export function earnedValue(contractValue: number, progress: number) {
  return contractValue * progress;
}

/**
 * Expected progress by a date.
 * DEMO ASSUMPTION: linear plan between start and expected completion.
 * Planned man-days and planned expenses to date follow the same curve.
 */
export function expectedProgress(elapsedDays: number, totalDays: number) {
  if (totalDays <= 0) return 1;
  return Math.min(1, Math.max(0, elapsedDays / totalDays));
}

// ---------------------------------------------------------------- cost heads

/**
 * Wages = consumed man-days × employee Daily Cost.
 * DEMO ASSUMPTION: the employee's CURRENT daily cost is applied to all
 * man-days, so a rate change re-prices the project immediately. Switch to
 * snapshotting the rate on each attendance entry if Aerosys prefers.
 */
export const WAGE_RATE_MODE = "current-daily-cost" as const;

/** Operation cost is 20% of the work order value unless Management changes it in Settings. */
export const DEFAULT_OPERATION_COST_PCT = 20;

/**
 * Operation cost = work order value × operation cost % (Settings, same for every project).
 * Charged in full from the project's start, whatever its progress (Shreyash, 2026-12-04).
 * (It replaced the earlier ₹ per man-day rate set on each project.)
 */
export function operationCost(contractValue: number, operationCostPct: number) {
  return contractValue * (Math.max(0, operationCostPct) / 100);
}

/** Daily allowance per day away from base, in ₹, unless Management changes it in Settings. See allowance.ts. */
export const DEFAULT_DA_PER_DAY = 350;

/**
 * Instrument per-day value = asset value ÷ days from purchase to end of life
 * (as in Aerosys's costing sheet, where a ₹80,000 instrument over 730 days costs ₹110/day).
 */
export function instrumentPerDayValue(i: Pick<Instrument, "assetValue" | "purchaseDate" | "endOfLifeDate">) {
  return i.assetValue / Math.max(1, daysBetween(i.purchaseDate, i.endOfLifeDate));
}

/** Instrument charge to a project = per-day value × days deployed on it. */
export function instrumentCharge(perDayValue: number, days: number) {
  return perDayValue * days;
}

/**
 * Cost types entered on a project's Costs tab that count as "Incentives & allowances".
 * Incentives are a cost to the company, like the allowances, so they reduce profit.
 * DA is not one of them any more: it is worked out from daily logs (allowance.ts) and has its own cost head.
 */
export const ALLOWANCE_COST_TYPES = ["incentive", "accommodation", "travel", "electricity"] as const;
export type AllowanceCostType = (typeof ALLOWANCE_COST_TYPES)[number];

export const PROJECT_COST_TYPE_LABEL: Record<ProjectCostType, string> = {
  incentive: "Incentive",
  da: "DA (old manual entry)",
  accommodation: "Accommodation",
  travel: "Travel allowance",
  electricity: "Electricity bill",
  subcontract: "Sub-contract",
  hire: "Equipment hire",
  other: "Other",
};

/** Manual DA entries made before DA was automatic. They are kept and listed, but not counted, so DA isn't counted twice. */
export const isRetiredCost = (type: ProjectCostType) => type === "da";

export const isAllowanceCost = (type: ProjectCostType): type is AllowanceCostType => (ALLOWANCE_COST_TYPES as readonly string[]).includes(type);

/** Miscellaneous cost defaults to 5% of the work order value; each project can change its %. */
export const DEFAULT_MISC_PCT = 5;

/**
 * Miscellaneous cost = work order value × misc %.
 * Charged in full from the project's start, whatever its progress (Shreyash, 2026-12-04).
 */
export function miscCost(contractValue: number, miscPct: number) {
  return contractValue * (Math.max(0, miscPct) / 100);
}

// ---------------------------------------------------------------- projection

/** Below this progress, performance-based projection is too volatile; fall back to budget. */
export const MIN_PROGRESS_FOR_PERFORMANCE_PROJECTION = 0.1;

export const PROJECTION_LABEL: Record<ProjectionMethod | "actual", string> = {
  performance: "Cost to date ÷ progress — assumes current cost efficiency continues",
  budget: "Cost to date + budgeted cost of remaining work",
  actual: "Project complete — final cost equals actual cost",
};

/**
 * Projected final cost (an ESTIMATE – never presented as actual).
 *  performance: Final = Cost to Date ÷ Progress
 *  budget:      Final = Cost to Date + Budget × (1 − Progress)
 */
/**
 * Projected final cost when some cost is fixed up front (operation cost and miscellaneous, charged in full from the start).
 * The fixed part is not extrapolated: only the rest of the cost, and the rest of the budget, are projected.
 */
export function projectFinalCostWithFixed(opts: {
  costToDate: number;
  fixedCost: number;
  progress: number;
  budget: number;
  completed: boolean;
  method: ProjectionMethod;
}): { finalCost: number; methodUsed: ProjectionMethod | "actual" } {
  const { fixedCost, costToDate, budget, ...rest } = opts;
  const r = projectFinalCost({ ...rest, costToDate: costToDate - fixedCost, budget: Math.max(0, budget - fixedCost) });
  return { finalCost: r.finalCost + fixedCost, methodUsed: r.methodUsed };
}

export function projectFinalCost(opts: {
  costToDate: number;
  progress: number;
  budget: number;
  completed: boolean;
  method: ProjectionMethod;
}): { finalCost: number; methodUsed: ProjectionMethod | "actual" } {
  const { costToDate, progress, budget, completed, method } = opts;
  if (completed || progress >= 1) return { finalCost: costToDate, methodUsed: "actual" };
  if (method === "performance" && progress >= MIN_PROGRESS_FOR_PERFORMANCE_PROJECTION)
    return { finalCost: costToDate / progress, methodUsed: "performance" };
  return { finalCost: costToDate + budget * (1 - progress), methodUsed: "budget" };
}

// ---------------------------------------------------------------- health thresholds

/**
 * KPI colour thresholds. Not yet confirmed by the client – tune here.
 * Ratios compare consumption % against progress % (1.0 = consuming exactly
 * in step with work done).
 */
export const HEALTH_THRESHOLDS = {
  /** Progress points behind the linear plan. */
  progressBehindWarn: 5,
  progressBehindBad: 15,
  /** Running PPI variance vs baseline (%). */
  runningPpiGood: 2,
  runningPpiBad: -10,
  /** Man-day utilisation ÷ progress. */
  manDayRatioWarn: 1.08,
  manDayRatioBad: 1.25,
  /** Expense utilisation ÷ progress. */
  expenseRatioWarn: 1.08,
  expenseRatioBad: 1.25,
  /** Idle man-days as % of consumed man-days. */
  idleShareWarn: 5,
  idleShareBad: 12,
  /** Projected margin below this is red (below settings.targetMarginPct is amber). */
  marginBad: 5,
  /** Ignore consumption ratios until this much progress exists. */
  minProgressForRatios: 0.05,
};

export const DEFAULT_SETTINGS: AppSettings = {
  companyName: "Aerosys HVAC Solutions Pvt Ltd",
  deadlineAlertDays: 14,
  hoursPerManDay: 8,
  projectionMethod: "performance",
  targetMarginPct: 20,
  operationCostPct: DEFAULT_OPERATION_COST_PCT,
  daPerDay: DEFAULT_DA_PER_DAY,
};
