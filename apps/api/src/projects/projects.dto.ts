import { z } from 'zod';
import { isoDate } from '../common/dates.js';

const money = z.number().nonnegative();

export const PROJECT_STATUSES = ['planning', 'active', 'on_hold', 'completed', 'archived'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

/**
 * Body for POST /api/projects and PUT /api/projects/:id. Same fields as the
 * web form: client, site and type travel as names; the API turns each into a
 * row id, adding it to its list the first time it appears ("Add new").
 */
export const ProjectInputSchema = z
  .object({
    /** Free text in any format. Leave out (or blank) to get the next PRJ-YYYY-NNN. */
    code: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.string().trim().max(80).optional()),
    name: z.string().trim().min(4, 'Name must be at least 4 characters').max(160),
    clientName: z.string().trim().min(2, 'Client is required').max(120),
    site: z.string().trim().min(2, 'Site / location is required').max(120),
    projectType: z.string().trim().min(2, 'Project type is required').max(80),
    workOrderNo: z.string().trim().max(60).default(''),
    /** Leave out, or send null or "", when it isn't known yet. */
    workOrderDate: z.preprocess((v) => (v === '' ? null : v), isoDate.nullable()).default(null),
    endClient: z.string().trim().max(160).default(''),
    managerId: z.uuid('Select a project manager'),
    contractValue: z.number().positive('Work order value must be greater than zero'),
    /** Budgeted total cost: entered by the user, no default. */
    estimatedCost: money,
    allottedManDays: z.number().positive('Allotted man-days must be greater than zero'),
    allottedExpenses: money.default(0),
    operationalCostPerManDay: money.default(150),
    /** Miscellaneous cost as a % of the work order value. */
    miscPct: z.number().min(0).max(100).default(5),
    startDate: isoDate,
    endDate: isoDate,
    description: z.string().trim().max(2000).default(''),
    status: z.enum(PROJECT_STATUSES).default('planning'),
  })
  .refine((p) => p.endDate >= p.startDate, { path: ['endDate'], message: 'Expected completion must be after the start date' });

export type ProjectInput = z.infer<typeof ProjectInputSchema>;

export const ProjectStatusSchema = z.object({ status: z.enum(PROJECT_STATUSES) });

/** What the API returns: the same shape as the web app's `Project` type. */
export interface ProjectDto {
  id: string;
  code: string;
  name: string;
  clientName: string;
  site: string;
  projectType: string;
  workOrderNo: string;
  workOrderDate: string | null;
  endClient: string;
  managerId: string;
  contractValue: number;
  estimatedCost: number;
  allottedManDays: number;
  allottedExpenses: number;
  operationalCostPerManDay: number;
  miscPct: number;
  startDate: string;
  endDate: string;
  periodStart: string;
  description: string;
  status: ProjectStatus;
  createdAt: Date;
  updatedAt: Date;
}
