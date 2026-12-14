import { z } from 'zod';
import { isoDate } from '../common/dates.js';

/** Body for POST /api/leaves: one person's days off, planned ahead or taken on the day. */
export const LeaveInputSchema = z
  .object({
    employeeId: z.uuid(),
    fromDate: isoDate,
    toDate: isoDate,
    note: z.string().trim().max(300).default(''),
  })
  .refine((l) => l.toDate >= l.fromDate, { path: ['toDate'], message: 'The last day must be on or after the first day' });
export type LeaveInput = z.infer<typeof LeaveInputSchema>;

/** GET /api/leaves?from=…&to=…: leave that overlaps the range. */
export const LeaveQuerySchema = z.object({ from: isoDate, to: isoDate });
export type LeaveQuery = z.infer<typeof LeaveQuerySchema>;

export interface LeaveDto {
  id: string;
  employeeId: string;
  fromDate: string;
  toDate: string;
  note: string;
  recordedById: string | null;
  createdAt: string;
}
