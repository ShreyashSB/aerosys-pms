import { z } from 'zod';
import { isoDate } from '../common/dates.js';

/** Types that can be added. `da` is no longer one: DA is worked out from daily logs (older `da` rows stay but don't count). */
export const PROJECT_COST_TYPES = ['incentive', 'accommodation', 'travel', 'electricity', 'subcontract', 'hire', 'other'] as const;

/** Body for POST /api/projects/:projectId/costs. */
export const ProjectCostInputSchema = z.object({
  type: z.enum(PROJECT_COST_TYPES),
  /** Optional: the type alone is enough for an allowance or a bill. */
  description: z.string().trim().max(500).default(''),
  amount: z.number().positive('Amount must be greater than zero'),
  date: isoDate,
});
export type ProjectCostInput = z.infer<typeof ProjectCostInputSchema>;
