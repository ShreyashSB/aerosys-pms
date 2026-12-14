CREATE TABLE "leaves" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"from_date" date NOT NULL,
	"to_date" date NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"recorded_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leaves_dates_check" CHECK ("leaves"."to_date" >= "leaves"."from_date")
);
--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "deadline_alert_days" SET DEFAULT 15;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "work_type" text;--> statement-breakpoint
ALTER TABLE "leaves" ADD CONSTRAINT "leaves_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaves" ADD CONSTRAINT "leaves_recorded_by_id_employees_id_fk" FOREIGN KEY ("recorded_by_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leaves_employee_idx" ON "leaves" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "leaves_dates_idx" ON "leaves" USING btree ("from_date","to_date");--> statement-breakpoint
-- Existing site staff: technicians by their designation, everyone else on sites as engineers. Office staff stay empty.
UPDATE "employees" SET "work_type" = CASE WHEN "designation" ILIKE '%technician%' THEN 'technician' ELSE 'engineer' END WHERE "is_site_engineer";--> statement-breakpoint
-- "Ending soon" on the planning page is 15 days (Shreyash, 14 Dec 2026); only the old untouched default moves.
UPDATE "settings" SET "deadline_alert_days" = 15 WHERE "deadline_alert_days" = 14;
