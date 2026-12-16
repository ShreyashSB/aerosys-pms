CREATE TABLE "project_plans" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"stage" text DEFAULT 'enquiry' NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"need_engineers" integer DEFAULT 0 NOT NULL,
	"need_technicians" integer DEFAULT 0 NOT NULL,
	"need_instruments" integer DEFAULT 0 NOT NULL,
	"budget_checked" boolean DEFAULT false NOT NULL,
	"scope_checked" boolean DEFAULT false NOT NULL,
	"updated_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_plans_stage_check" CHECK ("project_plans"."stage" IN ('enquiry', 'tender', 'confirmed')),
	CONSTRAINT "project_plans_needs_check" CHECK ("project_plans"."need_engineers" >= 0 AND "project_plans"."need_technicians" >= 0 AND "project_plans"."need_instruments" >= 0)
);
--> statement-breakpoint
CREATE TABLE "week_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"week_start" date NOT NULL,
	"employee_id" uuid NOT NULL,
	"project_id" uuid,
	"other_site" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"recorded_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "week_plans_employee_week_unique" UNIQUE("employee_id","week_start")
);
--> statement-breakpoint
ALTER TABLE "project_plans" ADD CONSTRAINT "project_plans_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_plans" ADD CONSTRAINT "project_plans_updated_by_id_employees_id_fk" FOREIGN KEY ("updated_by_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "week_plans" ADD CONSTRAINT "week_plans_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "week_plans" ADD CONSTRAINT "week_plans_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "week_plans" ADD CONSTRAINT "week_plans_recorded_by_id_employees_id_fk" FOREIGN KEY ("recorded_by_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "week_plans_week_idx" ON "week_plans" USING btree ("week_start");