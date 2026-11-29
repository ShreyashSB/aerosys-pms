import { ApiError, clone, db, simulateLatency } from "@/api/mockDb";
import { marksOf, type WithMarks } from "@/api/demoMarks";
import { todayISO } from "@/lib/dates";
import { uid } from "@/lib/utils";
import type { AttendanceMark, AttendanceMarkInput, AttendanceQuery, ID, ISODate } from "@/types/models";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The same rules as the server (apps/api/src/site-attendance/site-attendance.dto.ts). */
export function normaliseMark(m: AttendanceMarkInput): AttendanceMarkInput {
  const mark = { ...m, otherSite: m.otherSite.trim(), remarks: m.remarks.trim(), inTime: m.inTime || null, outTime: m.outTime || null };
  if (mark.status === "absent") return { ...mark, projectId: null, otherSite: "", inTime: null, outTime: null };
  if (mark.projectId) mark.otherSite = "";
  return mark;
}

export function markProblem(m: AttendanceMarkInput): string | null {
  if (m.status === "absent") return null;
  if ((m.inTime && !TIME.test(m.inTime)) || (m.outTime && !TIME.test(m.outTime))) return "Use HH:MM for times, e.g. 09:30";
  if (m.inTime && m.outTime && m.outTime <= m.inTime) return "Out time must be after in time";
  return null;
}

export const attendanceService = {
  // GET /api/site-attendance?from=…&to=…
  async list(q: AttendanceQuery): Promise<AttendanceMark[]> {
    await simulateLatency(80, 200);
    return clone(
      marksOf(db.read())
        .filter(
          (m) =>
            m.date >= q.from &&
            m.date <= q.to &&
            (!q.employeeId || m.employeeId === q.employeeId) &&
            (!q.projectId || m.projectId === q.projectId) &&
            (!q.status || m.status === q.status),
        )
        .sort((a, b) => a.date.localeCompare(b.date)),
    );
  },

  // PUT /api/site-attendance/:date  — `recordedById` is worked out from the sign-in on the server.
  async saveDay(date: ISODate, marks: AttendanceMarkInput[], clear: ID[], recordedById: ID): Promise<AttendanceMark[]> {
    await simulateLatency();
    if (date > todayISO()) throw new ApiError("Attendance can't be marked for a future date");
    const clean = marks.map(normaliseMark);
    for (const m of clean) {
      const problem = markProblem(m);
      if (problem) throw new ApiError(problem);
    }
    return db.write((data) => {
      const store = marksOf(data).filter((m) => !(m.date === date && clear.includes(m.employeeId)));
      const now = new Date().toISOString();
      for (const m of clean) {
        if (!data.employees.some((e) => e.id === m.employeeId)) throw new ApiError("Employee not found", 404);
        const existing = store.find((x) => x.date === date && x.employeeId === m.employeeId);
        if (existing) Object.assign(existing, m, { recordedById, updatedAt: now });
        else store.push({ ...m, id: uid("att"), date, recordedById, updatedAt: now });
      }
      (data as WithMarks).siteAttendance = store;
      return clone(store.filter((m) => m.date === date));
    });
  },
};
