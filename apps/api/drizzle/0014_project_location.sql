ALTER TABLE "projects" ADD COLUMN "country" text DEFAULT 'India' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "state" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "city" text;