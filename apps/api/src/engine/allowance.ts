// Copied from apps/web/src/domain/allowance.ts by `pnpm --filter @aerosys/api sync:engine`. Edit the web file, not this one.
/**
 * Daily allowance (DA): worked out from daily logs, never typed in.
 *
 *   An employee earns DA for each day a daily log shows them working on a project (on site, off site or idle —
 *   any status that uses a man-day) when that project is in a different city from the employee's base location.
 *   DA = days × the "DA per day" in Settings (₹350 unless Management changes it).
 *
 * Places are compared at city level, using the built-in city list in places.ts:
 *   - project: its City field, or else a city recognised in its Site / area text (older projects);
 *   - employee: the City picked for their base location, or for an older employee not yet updated, a city recognised
 *     in their old Base location text ("Pune HO" → Pune, "Mumbai Office" → Mumbai).
 * When either side can't be matched to a listed city, no DA is counted for that day, and the day is reported as
 * "unknown" so someone can fill in the missing city instead of DA being guessed.
 *
 * An employee gets at most one DA per date, even if two projects logged them that day (the first project by name
 * takes it), so DA is never counted twice.
 */
import type { DailyLog, Employee, Project } from "./models.js";
import { MAN_DAY_WEIGHT } from "./assumptions.js";
import { suggestCity } from "../projects/places.js";

export interface DaDay {
  employeeId: string;
  projectId: string;
  date: string;
}

/** An employee's base city, or null when none is picked and their old base location text doesn't name a listed city. */
export function baseCity(e: Pick<Employee, "baseCity" | "baseLocation">): string | null {
  return e.baseCity || suggestCity(e.baseLocation)?.city || null;
}

/** A project's city, or null when neither its City nor its Site / area names a listed city. */
export function projectCity(p: Pick<Project, "city" | "site">): string | null {
  return p.city || suggestCity(p.site)?.city || null;
}

export interface DaDays {
  /** Days that earn DA. */
  days: DaDay[];
  /** Working days where DA couldn't be decided because a city is missing, per project. */
  unknown: Map<string, { employeeIds: Set<string>; projectCityMissing: boolean }>;
}

export function computeDaDays(dailyLogs: DailyLog[], employees: Employee[], projects: Project[]): DaDays {
  const empCity = new Map(employees.map((e) => [e.id, baseCity(e)]));
  const proj = new Map(projects.map((p) => [p.id, p]));
  const projCity = new Map(projects.map((p) => [p.id, projectCity(p)]));
  const taken = new Set<string>();
  const days: DaDay[] = [];
  const unknown: DaDays["unknown"] = new Map();
  const logs = [...dailyLogs].sort(
    (a, b) => a.date.localeCompare(b.date) || (proj.get(a.projectId)?.name ?? "").localeCompare(proj.get(b.projectId)?.name ?? ""),
  );
  for (const log of logs) {
    if (!proj.has(log.projectId)) continue;
    const pc = projCity.get(log.projectId) ?? null;
    for (const a of log.attendance) {
      if (MAN_DAY_WEIGHT[a.status] <= 0) continue;
      const ec = empCity.get(a.employeeId) ?? null;
      if (!pc || !ec) {
        let u = unknown.get(log.projectId);
        if (!u) unknown.set(log.projectId, (u = { employeeIds: new Set(), projectCityMissing: !pc }));
        if (pc && !ec) u.employeeIds.add(a.employeeId);
        continue;
      }
      if (pc === ec) continue;
      const key = `${a.employeeId}|${log.date}`;
      if (taken.has(key)) continue;
      taken.add(key);
      days.push({ employeeId: a.employeeId, projectId: log.projectId, date: log.date });
    }
  }
  return { days, unknown };
}

export interface EmployeeDa {
  employeeId: string;
  days: number;
  amount: number;
}

/** DA per employee from a list of DA days, most first. */
export function daByEmployee(days: DaDay[], perDay: number): EmployeeDa[] {
  const m = new Map<string, number>();
  for (const d of days) m.set(d.employeeId, (m.get(d.employeeId) ?? 0) + 1);
  return [...m].map(([employeeId, n]) => ({ employeeId, days: n, amount: n * perDay })).sort((a, b) => b.days - a.days);
}

export interface MonthlyDaRow {
  /** YYYY-MM */
  month: string;
  employeeId: string;
  days: number;
  amount: number;
  projectIds: string[];
}

/** DA per employee per month, for the DA report. */
export function daByEmployeeMonth(days: DaDay[], perDay: number): MonthlyDaRow[] {
  const m = new Map<string, MonthlyDaRow>();
  for (const d of days) {
    const month = d.date.slice(0, 7);
    const key = `${month}|${d.employeeId}`;
    let r = m.get(key);
    if (!r) m.set(key, (r = { month, employeeId: d.employeeId, days: 0, amount: 0, projectIds: [] }));
    r.days++;
    r.amount += perDay;
    if (!r.projectIds.includes(d.projectId)) r.projectIds.push(d.projectId);
  }
  return [...m.values()];
}
