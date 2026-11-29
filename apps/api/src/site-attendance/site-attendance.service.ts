import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import { todayIST } from '../common/dates.js';
import { DB, type Database } from '../db/db.module.js';
import { employees, projects, siteAttendance } from '../db/schema.js';
import type { DayInput, ListQuery, SiteAttendanceDto } from './site-attendance.dto.js';

const columns = {
  id: siteAttendance.id,
  date: siteAttendance.date,
  employeeId: siteAttendance.employeeId,
  status: siteAttendance.status,
  projectId: siteAttendance.projectId,
  otherSite: siteAttendance.otherSite,
  inTime: siteAttendance.inTime,
  outTime: siteAttendance.outTime,
  remarks: siteAttendance.remarks,
  recordedById: siteAttendance.recordedById,
  updatedAt: siteAttendance.updatedAt,
};

const toDto = (r: Omit<SiteAttendanceDto, 'updatedAt'> & { updatedAt: Date }): SiteAttendanceDto => ({ ...r, updatedAt: r.updatedAt.toISOString() });

@Injectable()
export class SiteAttendanceService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(q: ListQuery): Promise<SiteAttendanceDto[]> {
    const rows = await this.db
      .select(columns)
      .from(siteAttendance)
      .where(
        and(
          gte(siteAttendance.date, q.from),
          lte(siteAttendance.date, q.to),
          q.employeeId ? eq(siteAttendance.employeeId, q.employeeId) : undefined,
          q.projectId ? eq(siteAttendance.projectId, q.projectId) : undefined,
          q.status ? eq(siteAttendance.status, q.status) : undefined,
        ),
      )
      .orderBy(asc(siteAttendance.date));
    return rows.map(toDto);
  }

  /** Saves a day's marks in one go: each listed person's mark is added or replaced, and `clear` removes marks. */
  async saveDay(date: string, input: DayInput, recordedById: string): Promise<SiteAttendanceDto[]> {
    if (date > todayIST()) throw new BadRequestException("Attendance can't be marked for a future date");
    await this.db.transaction(async (tx) => {
      const empIds = [...new Set(input.marks.map((m) => m.employeeId))];
      if (empIds.length) {
        const found = await tx.select({ id: employees.id }).from(employees).where(inArray(employees.id, empIds));
        if (found.length !== empIds.length) throw new BadRequestException('Employee not found');
      }
      const projectIds = [...new Set(input.marks.flatMap((m) => (m.projectId ? [m.projectId] : [])))];
      if (projectIds.length) {
        const found = await tx.select({ id: projects.id }).from(projects).where(inArray(projects.id, projectIds));
        if (found.length !== projectIds.length) throw new BadRequestException('Project not found');
      }
      if (input.clear.length) {
        await tx.delete(siteAttendance).where(and(eq(siteAttendance.date, date), inArray(siteAttendance.employeeId, input.clear)));
      }
      for (const m of input.marks) {
        const values = { ...m, date, recordedById };
        await tx
          .insert(siteAttendance)
          .values(values)
          .onConflictDoUpdate({
            target: [siteAttendance.employeeId, siteAttendance.date],
            set: { status: m.status, projectId: m.projectId, otherSite: m.otherSite, inTime: m.inTime, outTime: m.outTime, remarks: m.remarks, recordedById, updatedAt: new Date() },
          });
      }
    });
    return this.list({ from: date, to: date });
  }
}
