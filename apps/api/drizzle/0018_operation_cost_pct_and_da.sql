-- Operation cost becomes one company-wide % of the work order (replacing each project's ₹ per man-day, whose column stays, unused).
-- DA is worked out from daily logs at this rate; older manual DA rows in project_costs stay but no longer count.
ALTER TABLE "settings" ADD COLUMN "operation_cost_pct" numeric(5, 2) DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "da_per_day" numeric(14, 2) DEFAULT 350 NOT NULL;