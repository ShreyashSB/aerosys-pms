CREATE TABLE "site_attendance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" date NOT NULL,
	"employee_id" uuid NOT NULL,
	"status" text NOT NULL,
	"project_id" uuid,
	"other_site" text DEFAULT '' NOT NULL,
	"in_time" text,
	"out_time" text,
	"remarks" text DEFAULT '' NOT NULL,
	"recorded_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_attendance_employee_date_unique" UNIQUE("employee_id","date"),
	CONSTRAINT "site_attendance_status_check" CHECK ("site_attendance"."status" IN ('present', 'absent'))
);
--> statement-breakpoint
ALTER TABLE "site_attendance" ADD CONSTRAINT "site_attendance_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_attendance" ADD CONSTRAINT "site_attendance_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_attendance" ADD CONSTRAINT "site_attendance_recorded_by_id_employees_id_fk" FOREIGN KEY ("recorded_by_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "site_attendance_date_idx" ON "site_attendance" USING btree ("date");--> statement-breakpoint
CREATE INDEX "site_attendance_project_idx" ON "site_attendance" USING btree ("project_id");