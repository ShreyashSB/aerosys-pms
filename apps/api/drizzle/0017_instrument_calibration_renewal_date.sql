ALTER TABLE "instruments" ADD COLUMN "calibration_renewal_date" date;--> statement-breakpoint
-- Carry over the "valid until" date that used to sit on the certificate, then drop it from there.
UPDATE "instruments" SET "calibration_renewal_date" = ("calibration"->>'validUntil')::date WHERE "calibration" ? 'validUntil' AND "calibration"->>'validUntil' ~ '^\d{4}-\d{2}-\d{2}$';--> statement-breakpoint
UPDATE "instruments" SET "calibration" = "calibration" - 'validUntil' WHERE "calibration" ? 'validUntil';
