import type { AttendanceMark, Leave } from "@/types/models";
import type { Database } from "./seed";

/**
 * The demo data keeps attendance tracker marks and leave next to the other lists; demo data saved before those
 * features has none.
 */
export type WithMarks = Database & { siteAttendance?: AttendanceMark[]; leaves?: Leave[] };
export const marksOf = (data: Database): AttendanceMark[] => (data as WithMarks).siteAttendance ?? [];
export const leavesOf = (data: Database): Leave[] => (data as WithMarks).leaves ?? [];
