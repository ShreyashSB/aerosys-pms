import type { AttendanceMark } from "@/types/models";
import type { Database } from "./seed";

/** The demo data keeps attendance tracker marks next to the other lists; demo data saved before the tracker has none. */
export type WithMarks = Database & { siteAttendance?: AttendanceMark[] };
export const marksOf = (data: Database): AttendanceMark[] => (data as WithMarks).siteAttendance ?? [];
