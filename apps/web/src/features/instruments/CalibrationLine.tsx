import { FileCheck2 } from "lucide-react";
import { addDays, todayISO } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import type { Instrument } from "@/types/models";

/** Calibration state from the renewal date: overdue, due within 30 days, fine later on, or not set. */
export function calibrationState(i: Instrument): "overdue" | "soon" | "ok" | "none" {
  const due = i.calibrationRenewalDate;
  if (!due) return "none";
  const today = todayISO();
  return due < today ? "overdue" : due <= addDays(today, 30) ? "soon" : "ok";
}

/**
 * "Calibration due 12 Mar 2027" from the renewal date: amber when it is due within 30 days, red once overdue.
 * With no renewal date, a certificate on file is still mentioned; with neither, nothing is shown.
 */
export function CalibrationLine({ instrument }: { instrument: Instrument }) {
  const due = instrument.calibrationRenewalDate ?? null;
  if (!due && !instrument.calibration) return null;
  const today = todayISO();
  const tone = !due ? "text-muted-foreground" : due < today ? "text-danger" : due <= addDays(today, 30) ? "text-warning" : "text-success";
  const text = !due ? "Calibration certificate on file" : due < today ? `Calibration overdue since ${formatDate(due)}` : `Calibration due ${formatDate(due)}`;
  return (
    <p className={`mt-0.5 flex items-center gap-1 text-xs ${tone}`}>
      <FileCheck2 className="size-3" /> {text}
    </p>
  );
}
