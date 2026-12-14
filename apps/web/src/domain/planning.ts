/**
 * The planning page's rules, kept apart from the screen so they can be tested:
 * - each project's end date as red (still open past its end date), yellow (ends
 *   within the "ending soon" days, 15 unless changed in Settings) or finished;
 * - each engineer's and technician's day as working, on leave or idle.
 */
import type { AppSettings, DailyLog, Employee, Instrument, ISODate, Leave, PlanStage, Project, ProjectAssignment, WorkType } from "@/types/models";
import { idleManDays } from "./assumptions";
import { addDays, daysBetween, parseISODate } from "@/lib/dates";

export const WORK_TYPE_LABEL: Record<WorkType, string> = { engineer: "Engineer", technician: "Technician" };

export type DeadlineKey = "overdue" | "soon" | "on_track" | "finished";

export interface Deadline {
  key: DeadlineKey;
  /** Days from today to the end date; below 0 when it has passed. */
  daysLeft: number;
  label: string;
}

export const DEADLINE_LABEL: Record<DeadlineKey, string> = {
  overdue: "Past end date",
  soon: "Ending soon",
  on_track: "On schedule",
  finished: "Finished",
};

/**
 * Red only for a project that is still open (Active) after its end date; a project that finished late is
 * "finished", not red. Yellow when the end date is within `soonDays` days.
 */
export function deadlineOf(project: Pick<Project, "status" | "endDate">, today: ISODate, soonDays: number): Deadline {
  const daysLeft = daysBetween(today, project.endDate);
  if (project.status === "completed") return { key: "finished", daysLeft, label: "Finished" };
  if (daysLeft < 0) return { key: "overdue", daysLeft, label: `${-daysLeft} day${daysLeft === -1 ? "" : "s"} past end date` };
  if (daysLeft <= soonDays) return { key: "soon", daysLeft, label: daysLeft === 0 ? "Ends today" : `Ends in ${daysLeft} day${daysLeft === 1 ? "" : "s"}` };
  return { key: "on_track", daysLeft, label: `${daysLeft} days left` };
}

export type DayState = "working" | "leave" | "idle";
export const DAY_STATES: DayState[] = ["working", "leave", "idle"];
export const DAY_STATE_LABEL: Record<DayState, string> = { working: "Working", leave: "On leave", idle: "Idle" };

/** Engineers and technicians who were on the books that day (office staff are left out of the team chart). */
export function teamOn(employees: Employee[], date: ISODate): Employee[] {
  return employees.filter((e) => !!e.workType && e.status !== "inactive" && e.joiningDate <= date);
}

export function leaveOn(employeeId: string, date: ISODate, leaves: Leave[]): Leave | undefined {
  return leaves.find((l) => l.employeeId === employeeId && l.fromDate <= date && l.toDate >= date);
}

/** The project someone is on that day, from the project teams. Planning and archived projects don't count as work. */
export function projectOn(employeeId: string, date: ISODate, assignments: ProjectAssignment[], projects: Map<string, Project>) {
  for (const a of assignments) {
    if (a.employeeId !== employeeId || a.startDate > date || (a.endDate && a.endDate < date)) continue;
    const p = projects.get(a.projectId);
    if (!p || p.status === "planning" || p.status === "archived") continue;
    // A team left open on a project that has since finished or stopped stops counting at its end date.
    if (p.status !== "active" && p.endDate < date) continue;
    return p;
  }
  return undefined;
}

/**
 * Working when on a project team that day, on leave when leave covers it (or, for today only, when their status
 * says On leave), idle otherwise. Leave wins over a team: someone on leave isn't working that day.
 */
export function dayStateOf(e: Employee, date: ISODate, today: ISODate, assignments: ProjectAssignment[], projects: Map<string, Project>, leaves: Leave[]): DayState {
  if (leaveOn(e.id, date, leaves) || (date === today && e.status === "on_leave")) return "leave";
  return projectOn(e.id, date, assignments, projects) ? "working" : "idle";
}

export type Split = Record<DayState, { engineer: number; technician: number }>;
const emptySplit = (): Split => ({ working: { engineer: 0, technician: 0 }, leave: { engineer: 0, technician: 0 }, idle: { engineer: 0, technician: 0 } });

/** Today's team: one count per person. */
export function splitToday(employees: Employee[], today: ISODate, assignments: ProjectAssignment[], projects: Map<string, Project>, leaves: Leave[]) {
  const split = emptySplit();
  const people = teamOn(employees, today).map((e) => ({ e, state: dayStateOf(e, today, today, assignments, projects, leaves) }));
  for (const { e, state } of people) split[state][e.workType!]++;
  return { split, people };
}

/** Saturday and Sunday are the weekly off (Shreyash, 14 Dec 2026); they count as neither working nor idle. */
export const isWorkingDay = (date: ISODate) => {
  const day = parseISODate(date).getDay();
  return day !== 0 && day !== 6;
};

/** `month` is yyyy-mm. Returns its first and last day. */
export function monthRange(month: string): { from: ISODate; to: ISODate } {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const last = new Date(y, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/**
 * A month in person-days: every working day (Monday to Friday) of each engineer and technician, up to today for the
 * current month. Future days are left out: they are planning, not what happened.
 */
export function splitMonth(employees: Employee[], month: string, today: ISODate, assignments: ProjectAssignment[], projects: Map<string, Project>, leaves: Leave[]) {
  const split = emptySplit();
  const { from, to } = monthRange(month);
  const end = to < today ? to : today;
  let days = 0;
  for (let d = from; d <= end; d = addDays(d, 1)) {
    if (!isWorkingDay(d)) continue;
    days++;
    for (const e of teamOn(employees, d)) split[dayStateOf(e, d, today, assignments, projects, leaves)][e.workType!]++;
  }
  return { split, days, from, to: end };
}

export const splitTotal = (s: Split, state: DayState) => s[state].engineer + s[state].technician;

// ---------------------------------------------------------------- Phase 2: future projects, capacity, idle, weeks

export const PLAN_STAGE_LABEL: Record<PlanStage, string> = { enquiry: "Enquiry", tender: "Tender", confirmed: "Confirmed" };

const monthLabelFmt = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });
export const monthOf = (date: ISODate) => date.slice(0, 7);
export const monthLabel = (month: string) => monthLabelFmt.format(new Date(`${month}-01T00:00:00`));

/** yyyy-mm `n` months after `month`. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export interface FutureGroup {
  /** yyyy-mm, or "late" for planned projects whose start date has already passed. */
  key: string;
  label: string;
  projects: Project[];
}

/**
 * Future projects (status Planning) grouped by start month, from this month for `months` months. A planned
 * project whose start date has already passed comes first, as "Start date passed".
 */
export function futureGroups(projects: Project[], today: ISODate, months: number): FutureGroup[] {
  const first = monthOf(today);
  const last = addMonths(first, months - 1);
  const planned = projects.filter((p) => p.status === "planning").sort((a, b) => a.startDate.localeCompare(b.startDate));
  const groups: FutureGroup[] = [];
  const late = planned.filter((p) => p.startDate < today);
  if (late.length) groups.push({ key: "late", label: "Start date passed", projects: late });
  for (let m = first; m <= last; m = addMonths(m, 1)) {
    groups.push({ key: m, label: monthLabel(m), projects: planned.filter((p) => p.startDate >= today && monthOf(p.startDate) === m) });
  }
  return groups;
}

export interface Capacity {
  /** Engineers and technicians on no project team during the project's dates and not on leave when it starts. */
  freeEngineers: Employee[];
  freeTechnicians: Employee[];
  /** Instruments that are usable and in the store by the start date. */
  freeInstruments: number;
}

/** Whether someone is on a project team at any time between `from` and `to`. */
function busy(employeeId: string, from: ISODate, to: ISODate, assignments: ProjectAssignment[], projects: Map<string, Project>) {
  return assignments.some((a) => {
    if (a.employeeId !== employeeId) return false;
    const p = projects.get(a.projectId);
    if (!p || p.status === "archived" || p.status === "completed") return false;
    // A team left open runs to the project's end date.
    const end = a.endDate ?? p.endDate;
    return a.startDate <= to && end >= from;
  });
}

export function capacityFor(
  project: Project,
  employees: Employee[],
  assignments: ProjectAssignment[],
  projects: Map<string, Project>,
  leaves: Leave[],
  instruments: Instrument[],
): Capacity {
  const free = teamOn(employees, project.startDate).filter(
    (e) => e.status !== "on_leave" && !leaveOn(e.id, project.startDate, leaves) && !busy(e.id, project.startDate, project.endDate, assignments, projects),
  );
  // People based in the project's city come first.
  const local = (e: Employee) => (project.city && e.baseCity === project.city ? 0 : 1);
  free.sort((a, b) => local(a) - local(b) || a.name.localeCompare(b.name));
  const freeInstruments = instruments.filter((i) => {
    if (i.status === "retired" || i.status === "maintenance") return false;
    if (!i.assignedProjectId) return true;
    const p = projects.get(i.assignedProjectId);
    return !!p && p.endDate < project.startDate;
  }).length;
  return {
    freeEngineers: free.filter((e) => e.workType === "engineer"),
    freeTechnicians: free.filter((e) => e.workType === "technician"),
    freeInstruments,
  };
}

export interface IdleRow {
  employee: Employee;
  working: number;
  leave: number;
  /** Weekdays on no project team and not on leave. */
  idle: number;
  /** Idle man-days recorded in daily logs on site that month (waiting for material, approvals…). */
  idleManDays: number;
}

/** The month's idle report for engineers and technicians, Monday to Friday up to today. */
export function idleReport(
  employees: Employee[],
  month: string,
  today: ISODate,
  assignments: ProjectAssignment[],
  projects: Map<string, Project>,
  leaves: Leave[],
  logs: DailyLog[],
  settings: Pick<AppSettings, "hoursPerManDay">,
): { rows: IdleRow[]; days: number } {
  const { from, to } = monthRange(month);
  const end = to < today ? to : today;
  const rows = new Map<string, IdleRow>();
  for (const e of employees.filter((x) => !!x.workType && x.status !== "inactive")) rows.set(e.id, { employee: e, working: 0, leave: 0, idle: 0, idleManDays: 0 });
  let days = 0;
  for (let d = from; d <= end; d = addDays(d, 1)) {
    if (!isWorkingDay(d)) continue;
    days++;
    for (const e of teamOn(employees, d)) {
      const r = rows.get(e.id);
      if (!r) continue;
      const state = dayStateOf(e, d, today, assignments, projects, leaves);
      if (state === "working") r.working++;
      else if (state === "leave") r.leave++;
      else r.idle++;
    }
  }
  for (const l of logs) {
    if (l.date < from || l.date > end) continue;
    for (const a of l.attendance) {
      const r = rows.get(a.employeeId);
      if (r) r.idleManDays += idleManDays(a.status, a.idleHours, settings.hoursPerManDay);
    }
  }
  return { rows: [...rows.values()], days };
}

/** The Monday of the week `date` is in. */
export function weekStartOf(date: ISODate): ISODate {
  return addDays(date, -((parseISODate(date).getDay() + 6) % 7));
}
