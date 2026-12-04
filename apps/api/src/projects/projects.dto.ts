import { z } from 'zod';
import { isoDate } from '../common/dates.js';
import { DEFAULT_COUNTRY, findCity, findCountry, findState } from './places.js';

const money = z.number().nonnegative();

/** Empty text counts as "not picked yet". */
const optionalName = z.preprocess((v) => (v === '' ? null : v), z.string().trim().max(80).nullable()).default(null);

/**
 * Country, state and city must come from the built-in list (places.ts), so the map can always place the project.
 * State and city may be left empty, which older projects are until someone picks their city.
 */
const locationFields = {
  country: z.string().trim().default(DEFAULT_COUNTRY),
  state: optionalName,
  city: optionalName,
};

type Location = { country: string; state: string | null; city: string | null };
function checkLocation(l: Location, ctx: z.RefinementCtx) {
  if (!findCountry(l.country)) ctx.addIssue({ code: 'custom', path: ['country'], message: 'Pick a country from the list' });
  else if (l.state && !findState(l.country, l.state)) ctx.addIssue({ code: 'custom', path: ['state'], message: 'Pick a state from the list' });
  else if (l.city && !l.state) ctx.addIssue({ code: 'custom', path: ['state'], message: 'Pick the state of this city' });
  else if (l.city && !findCity(l.country, l.state, l.city)) ctx.addIssue({ code: 'custom', path: ['city'], message: 'Pick a city from the list for this state' });
}

/** Body for PATCH /api/projects/:id/location: just the place, e.g. when confirming a suggested city on the map. */
export const ProjectLocationSchema = z
  .object({ ...locationFields, state: z.string().trim().min(1, 'Pick a state'), city: z.string().trim().min(1, 'Pick a city') })
  .superRefine(checkLocation);
export type ProjectLocation = z.infer<typeof ProjectLocationSchema>;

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
    /** Optional building, campus or area. Left blank, it is filled with the city. */
    site: z.string().trim().max(120).default(''),
    ...locationFields,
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
    /** No longer used (operation cost is a company-wide % in Settings). Optional, and left unchanged when not sent. */
    operationalCostPerManDay: money.optional(),
    /** Miscellaneous cost as a % of the work order value. */
    miscPct: z.number().min(0).max(100).default(5),
    startDate: isoDate,
    endDate: isoDate,
    description: z.string().trim().max(2000).default(''),
    status: z.enum(PROJECT_STATUSES).default('planning'),
  })
  .refine((p) => p.endDate >= p.startDate, { path: ['endDate'], message: 'Expected completion must be after the start date' })
  .superRefine(checkLocation)
  .superRefine((p, ctx) => {
    if (!p.site && !p.city) ctx.addIssue({ code: 'custom', path: ['city'], message: 'Pick a city' });
    else if (p.site && p.site.length < 2) ctx.addIssue({ code: 'custom', path: ['site'], message: 'Site / area must be at least 2 characters' });
  })
  // Lists, logs and search show the site name, so a project without one uses its city.
  .transform((p) => ({ ...p, site: p.site || p.city || '' }));

export type ProjectInput = z.infer<typeof ProjectInputSchema>;

export const ProjectStatusSchema = z.object({ status: z.enum(PROJECT_STATUSES) });

/** What the API returns: the same shape as the web app's `Project` type. */
export interface ProjectDto {
  id: string;
  code: string;
  name: string;
  clientName: string;
  site: string;
  country: string;
  state: string | null;
  city: string | null;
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
