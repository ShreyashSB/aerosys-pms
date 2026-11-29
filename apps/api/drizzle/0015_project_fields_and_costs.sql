ALTER TABLE "project_costs" ALTER COLUMN "description" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "work_order_date" date;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "end_client" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "misc_pct" numeric(5, 2) DEFAULT 5 NOT NULL;--> statement-breakpoint
-- "Client PO date" is replaced by "Work order date": start each project's work order date from its PO date.
-- po_no and po_date stay in the table, untouched, so nothing entered earlier is lost.
UPDATE "projects" SET "work_order_date" = "po_date" WHERE "work_order_date" IS NULL AND "po_date" IS NOT NULL;
