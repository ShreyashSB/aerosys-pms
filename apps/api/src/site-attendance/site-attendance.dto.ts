import { z } from 'zod';
import { isoDate } from '../common/dates.js';

export const ATTENDANCE_STATUSES = ['present', 'absent'] as const;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM, e.g. 09:30');

/** One person's mark in PUT /api/site-attendance/:date. */
export const MarkInputSchema = z
  .object({
    employeeId: z.uuid(),
    status: z.enum(ATTENDANCE_STATUSES),
    projectId: z.uuid().nullable().default(null),
    otherSite: z.string().trim().max(200).default(''),
    inTime: time.nullable().default(null),
    outTime: time.nullable().default(null),
    remarks: z.string().trim().max(500).default(''),
  })
  // Someone absent was at no site and kept no hours.
  .transform((m) => (m.status === 'absent' ? { ...m, projectId: null, otherSite: '', inTime: null, outTime: null } : m))
  .refine((m) => !m.projectId || !m.otherSite, { path: ['otherSite'], message: 'Pick a project site or type another place, not both' })
  .refine((m) => !m.inTime || !m.outTime || m.outTime > m.inTime, { path: ['outTime'], message: 'Out time must be after in time' });
export type MarkInput = z.infer<typeof MarkInputSchema>;

/** Body for PUT /api/site-attendance/:date: marks to save, and people whose mark for the day is removed. */
export const DayInputSchema = z
  .object({
    marks: z.array(MarkInputSchema).max(1000).default([]),
    clear: z.array(z.uuid()).max(1000).default([]),
  })
  .refine((d) => new Set(d.marks.map((m) => m.employeeId)).size === d.marks.length, { path: ['marks'], message: 'Each person can be marked once a day' });
export type DayInput = z.infer<typeof DayInputSchema>;

export const ListQuerySchema = z
  .object({
    from: isoDate,
    to: isoDate,
    employeeId: z.uuid().optional(),
    projectId: z.uuid().optional(),
    status: z.enum(ATTENDANCE_STATUSES).optional(),
  })
  .refine((q) => q.to >= q.from, { path: ['to'], message: 'End date must be on or after the start date' });
export type ListQuery = z.infer<typeof ListQuerySchema>;

export interface SiteAttendanceDto {
  id: string;
  date: string;
  employeeId: string;
  status: string;
  projectId: string | null;
  otherSite: string;
  inTime: string | null;
  outTime: string | null;
  remarks: string;
  recordedById: string | null;
  updatedAt: string;
}
