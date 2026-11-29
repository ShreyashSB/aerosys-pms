import type { AttendanceMark, AttendanceMarkInput, Project } from "@/types/models";

/** The value of the "Site" dropdown for a place that is not a project. */
export const OTHER_SITE = "__other";

/** Projects offered in the Site dropdown: running ones first, then the rest, by name. Archived projects only if already picked. */
export function siteOptions(projects: Project[], keep: Set<string> = new Set()) {
  const byName = (a: Project, b: Project) => a.name.localeCompare(b.name);
  const running = projects.filter((p) => p.status === "active" || p.status === "planning" || p.status === "on_hold").sort(byName);
  const closed = projects.filter((p) => (p.status === "completed" || p.status === "archived") && (p.status === "completed" || keep.has(p.id))).sort(byName);
  return { running, closed };
}

export const projectLabel = (p: Project) => (p.site ? `${p.name} · ${p.site}` : p.name);

/** "Phoenix Mall · Viman Nagar", "Head office", or "—". */
export function siteText(m: Pick<AttendanceMark, "projectId" | "otherSite">, projectById: Map<string, Project>): string {
  if (m.projectId) {
    const p = projectById.get(m.projectId);
    return p ? projectLabel(p) : "Project removed";
  }
  return m.otherSite || "—";
}

/** Hours between in and out, e.g. 9.5. Null when either time is missing. */
export function hoursWorked(m: Pick<AttendanceMark, "inTime" | "outTime">): number | null {
  if (!m.inTime || !m.outTime) return null;
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const d = mins(m.outTime) - mins(m.inTime);
  return d > 0 ? d / 60 : null;
}

export const formatHours = (h: number | null) => (h === null ? "—" : `${Number.isInteger(h) ? h : h.toFixed(1)} h`);

/** "09:30" → "9:30 am", the way people read times in India. */
export function formatTime(t: string | null): string {
  if (!t) return "—";
  const h = Number(t.slice(0, 2));
  const m = t.slice(3, 5);
  return `${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`;
}

export const sameMark = (a: AttendanceMarkInput | undefined, b: AttendanceMarkInput | undefined) =>
  JSON.stringify(a ? [a.status, a.projectId, a.otherSite, a.inTime, a.outTime, a.remarks] : null) ===
  JSON.stringify(b ? [b.status, b.projectId, b.otherSite, b.inTime, b.outTime, b.remarks] : null);

export const toInput = (m: AttendanceMark): AttendanceMarkInput => ({
  employeeId: m.employeeId,
  status: m.status,
  projectId: m.projectId,
  otherSite: m.otherSite,
  inTime: m.inTime,
  outTime: m.outTime,
  remarks: m.remarks,
});
