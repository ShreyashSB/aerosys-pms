import { z } from 'zod';
import { isoDate } from '../common/dates.js';

export const PLAN_STAGES = ['enquiry', 'tender', 'confirmed'] as const;
const count = z.number().int().min(0).max(999);

/** Body for PUT /api/project-plans/:projectId. */
export const ProjectPlanInputSchema = z.object({
  stage: z.enum(PLAN_STAGES),
  comment: z.string().trim().max(1000).default(''),
  needEngineers: count.default(0),
  needTechnicians: count.default(0),
  needInstruments: count.default(0),
  budgetChecked: z.boolean().default(false),
  scopeChecked: z.boolean().default(false),
});
export type ProjectPlanInput = z.infer<typeof ProjectPlanInputSchema>;

export interface ProjectPlanDto extends ProjectPlanInput {
  projectId: string;
  updatedById: string | null;
  updatedAt: string;
}

/** One person's site for the week in PUT /api/week-plans/:weekStart. */
export const WeekEntrySchema = z
  .object({
    employeeId: z.uuid(),
    projectId: z.uuid().nullable().default(null),
    otherSite: z.string().trim().max(200).default(''),
    note: z.string().trim().max(300).default(''),
  })
  .refine((e) => !e.projectId || !e.otherSite, { path: ['otherSite'], message: 'Pick a project site or type another place, not both' })
  .refine((e) => !!e.projectId || !!e.otherSite, { path: ['projectId'], message: 'Pick a project site or type a place' });

/** Body for PUT /api/week-plans/:weekStart: entries to save, and people whose plan for the week is removed. */
export const WeekInputSchema = z
  .object({
    entries: z.array(WeekEntrySchema).max(1000).default([]),
    clear: z.array(z.uuid()).max(1000).default([]),
  })
  .refine((w) => new Set(w.entries.map((e) => e.employeeId)).size === w.entries.length, { path: ['entries'], message: 'Each person can have one site a week' });
export type WeekInput = z.infer<typeof WeekInputSchema>;

/** GET /api/week-plans?from=…&to=…: weeks starting in the range. */
export const WeekQuerySchema = z.object({ from: isoDate, to: isoDate });
export type WeekQuery = z.infer<typeof WeekQuerySchema>;

export interface WeekPlanDto {
  id: string;
  weekStart: string;
  employeeId: string;
  projectId: string | null;
  otherSite: string;
  note: string;
  recordedById: string | null;
  updatedAt: string;
}

/** Weeks start on Monday. */
export const isMonday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay() === 1;
