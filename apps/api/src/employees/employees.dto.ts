import { z } from 'zod';
import { isoDate } from '../common/dates.js';

export const DEPARTMENTS = ['Management', 'Projects', 'Engineering', 'Accounts', 'Admin', 'Service'] as const;
export const WORK_TYPES = ['engineer', 'technician'] as const;
export const EMPLOYEE_STATUSES = ['active', 'on_leave', 'inactive'] as const;

/** Body for POST /api/employees and PUT /api/employees/:id. Mirrors the web form. */
export const EmployeeInputSchema = z.object({
  /** Leave out to get the next EMP-NNN. */
  code: z.string().trim().min(1).max(20).optional(),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.email('Enter a valid email').trim().toLowerCase(),
  phone: z.string().trim().max(20).default(''),
  department: z.enum(DEPARTMENTS),
  designation: z.string().trim().min(2).max(80),
  dailyCost: z.number().nonnegative('Daily cost cannot be negative'),
  joiningDate: isoDate,
  status: z.enum(EMPLOYEE_STATUSES).default('active'),
  isSiteEngineer: z.boolean().default(false),
  /** Engineer or technician (planning split only; costing is the same). Null for office staff. */
  workType: z.enum(WORK_TYPES).nullish(),
  /** Old free-text base location; replaced by the city when one is picked. */
  baseLocation: z.string().trim().max(80).default(''),
  /** Picked from the built-in list; the city may also be a new town added from the dropdown. Null on older employees. */
  baseCountry: z.string().trim().max(60).nullish(),
  baseState: z.string().trim().max(80).nullish(),
  baseCity: z.string().trim().max(60).nullish(),
});

export type EmployeeInput = z.infer<typeof EmployeeInputSchema>;

/** Body for PATCH /api/employees/:id/base-location, e.g. confirming a suggested city. */
export const BaseLocationSchema = z.object({
  baseCountry: z.string().trim().min(1).max(60),
  baseState: z.string().trim().min(1).max(80),
  baseCity: z.string().trim().min(1, 'Pick a city').max(60),
});
export type BaseLocationInput = z.infer<typeof BaseLocationSchema>;
