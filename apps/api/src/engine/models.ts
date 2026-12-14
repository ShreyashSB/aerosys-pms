// Copied from apps/web/src/types/models.ts by `pnpm --filter @aerosys/api sync:engine`. Edit the web file, not this one.
/**
 * Core domain model. These types mirror what a future REST API would return.
 * Relationships are expressed via ids only (no embedded copies) so there is a
 * single source of truth for every entity.
 */

export type ID = string;
export type ISODate = string; // yyyy-mm-dd
export type ISODateTime = string;

export type Role = "management" | "project_manager" | "site_engineer" | "accounts" | "hr";

export interface User {
  id: ID;
  employeeId: ID;
  role: Role;
  email: string;
  /** Live database only: a switched-off login stays listed so it can be switched back on. */
  active?: boolean;
  /** Live database only: set on a new or reset login until its owner picks their own password. */
  mustChangePassword?: boolean;
}

export type Department = "Management" | "Projects" | "Engineering" | "Accounts" | "Admin" | "Service";
export type EmployeeStatus = "active" | "on_leave" | "inactive";
export type WorkType = "engineer" | "technician";

/** Days off for one person, planned ahead or taken on the day (both dates included). */
export interface Leave {
  id: ID;
  employeeId: ID;
  fromDate: ISODate;
  toDate: ISODate;
  note: string;
  recordedById: ID | null;
  createdAt: ISODateTime;
}
export type LeaveInput = Pick<Leave, "employeeId" | "fromDate" | "toDate" | "note">;

/** How firm a future (Planning status) project is. */
export type PlanStage = "enquiry" | "tender" | "confirmed";

/** Planning details of a future project: its stage, a comment and what it needs, for "can we take it up". */
export interface ProjectPlanInput {
  stage: PlanStage;
  comment: string;
  needEngineers: number;
  needTechnicians: number;
  needInstruments: number;
  /** Manual checks: the budget and the scope of work look workable. */
  budgetChecked: boolean;
  scopeChecked: boolean;
}
export interface ProjectPlan extends ProjectPlanInput {
  projectId: ID;
  updatedById: ID | null;
  updatedAt: ISODateTime;
}

/** Where one person is planned to be in a week (weekStart is a Monday): a project site or another place. */
export interface WeekPlanEntryInput {
  employeeId: ID;
  projectId: ID | null;
  otherSite: string;
  note: string;
}
export interface WeekPlanEntry extends WeekPlanEntryInput {
  id: ID;
  weekStart: ISODate;
  recordedById: ID | null;
  updatedAt: ISODateTime;
}

export interface Employee {
  id: ID;
  code: string; // EMP-001
  name: string;
  email: string;
  phone: string;
  department: Department;
  designation: string;
  /**
   * Internal project costing rate in ₹ per man-day. Entered directly by an
   * authorised user – deliberately NOT derived from salary / CTC.
   */
  dailyCost: number;
  joiningDate: ISODate;
  status: EmployeeStatus;
  isSiteEngineer: boolean;
  /** Engineer or technician, for the planning page's split; null for office staff. Costing is the same either way. */
  workType?: WorkType | null;
  /**
   * Where the employee is based, from the same Country / State / City list as projects (see domain/baseLocation.ts).
   * Null on older employees until someone picks their city.
   */
  baseCountry: string | null;
  baseState: string | null;
  baseCity: string | null;
  /** The old free-text base location, e.g. "Pune HO". Becomes the city's name once a city is picked. */
  baseLocation: string;
}

export type ProjectStatus = "planning" | "active" | "on_hold" | "completed" | "archived";

export interface Project {
  id: ID;
  /** Free text in any format, e.g. PRJ-2026-001 or AER/PUNE/14. */
  code: string;
  name: string;
  clientName: string;
  /** Free-text site or area, e.g. "Hinjewadi Phase 2". */
  site: string;
  /** Picked from the built-in list in src/domain/places.ts, so the project can go on the map. */
  country: string;
  /** Empty on older projects until someone picks their city. */
  state: string | null;
  city: string | null;
  managerId: ID;
  /** Work order value. */
  contractValue: number;
  /** Budgeted total cost (all cost heads). */
  estimatedCost: number;
  /** Commissioning, TAB, Design, Audit, Other or a type added from the form. */
  projectType: string;
  /** Client's work order number (as on the annexure). */
  workOrderNo: string;
  /** Date on the client's work order; null until known. */
  workOrderDate: ISODate | null;
  /** The client's own customer, when Aerosys works through a contractor. Free text. */
  endClient: string;
  /**
   * No longer used: operation cost is now a company-wide % of the work order (AppSettings.operationCostPct).
   * Still sent by the server for older projects; the app ignores it.
   */
  operationalCostPerManDay?: number;
  /** Miscellaneous cost as a % of the work order value (5% unless changed). */
  miscPct: number;
  /** Man-days allotted in the estimate – the PPI baseline. */
  allottedManDays: number;
  /** Budget for site expenses (travel, stay, consumables…). */
  allottedExpenses: number;
  startDate: ISODate;
  endDate: ISODate; // expected completion
  /** Start of the current measurement (RA bill) period – splits Previous vs Current BOQ quantities. */
  periodStart: ISODate;
  description: string;
  status: ProjectStatus;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/**
 * A project manager's review of one engineer, written when the project closes.
 * Feeds the engineer's history for performance reviews.
 */
export interface EngineerReview {
  id: ID;
  projectId: ID;
  employeeId: ID;
  reviewerId: ID; // employee id of the reviewer
  rating: 1 | 2 | 3 | 4 | 5;
  comments: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface ProjectAssignment {
  id: ID;
  projectId: ID;
  employeeId: ID;
  role: "Lead Engineer" | "Site Engineer" | "Technician" | "Supervisor";
  allocation: number; // planned % of time on the project (availability planning; wages come from daily logs)
  startDate: ISODate;
  endDate: ISODate | null; // null = still active
}

export type ExpenseCategory =
  | "Travel"
  | "Accommodation"
  | "Food"
  | "Local Conveyance"
  | "Site Material"
  | "Tools & Consumables"
  | "Other";


export interface Receipt {
  fileName: string;
  size: number;
  mimeType: string;
  dataUrl?: string; // small images kept locally to simulate upload
}

export interface Expense {
  id: ID;
  code: string;
  employeeId: ID;
  projectId: ID;
  category: ExpenseCategory;
  amount: number;
  date: ISODate;
  description: string;
  receipt: Receipt | null;
  /** When Accounts recorded it. A recorded expense counts towards project cost at once; there is no approval step. */
  submittedAt: ISODateTime;
}

export type InstrumentStatus = "available" | "assigned" | "maintenance" | "retired";
export type InstrumentCategory =
  | "Measurement"
  | "Refrigerant Handling"
  | "Air Balancing"
  | "Electrical Testing"
  | "Power Tools"
  | "Safety";

export interface Instrument {
  id: ID;
  code: string; // INS-001
  name: string;
  serialNumber: string;
  category: InstrumentCategory;
  /** Asset value in ₹ (what the instrument is worth to the company). */
  assetValue: number;
  purchaseDate: ISODate;
  /** Date the instrument is expected to be retired; with the purchase date it gives the per-day value. */
  endOfLifeDate: ISODate;
  /** Where the instrument is kept while not on a project (store, office…). */
  currentLocation: string;
  calibration: CalibrationCertificate | null;
  /** When the instrument is next due for calibration (optional, independent of the certificate). */
  calibrationRenewalDate: ISODate | null;
  status: InstrumentStatus;
  assignedEngineerId: ID | null;
  assignedProjectId: ID | null;
  notes: string;
}

/** Latest calibration certificate (optional PDF). */
export interface CalibrationCertificate {
  fileName: string;
  size: number;
  mimeType: string;
  dataUrl?: string; // small files kept locally to simulate upload
}

/** History of instrument deployments. Drives instrument/equipment cost. */
export interface ProjectInstrument {
  id: ID;
  instrumentId: ID;
  projectId: ID;
  engineerId: ID | null;
  assignedAt: ISODate;
  returnedAt: ISODate | null;
  /** Written when it came back to the store, e.g. its condition. Empty when none was given; missing on older demo data. */
  returnRemark?: string;
}

/** Built-in project types; more can be added from the project form. */
export const DEFAULT_PROJECT_TYPES = ["Commissioning", "TAB (Testing, Adjusting, Balancing)", "Design", "Audit", "Other"];

/** Values offered in the project form dropdowns. "Add new" in the form appends to these. */
export interface Lookups {
  clients: string[];
  sites: string[];
  projectTypes: string[];
}

/**
 * A bill or invoice entered by Accounts against a project.
 * Vendor bills are a project cost; client invoices are what Aerosys has billed the client.
 */
export type BillKind = "vendor_bill" | "client_invoice";

export interface ProjectBill {
  id: ID;
  projectId: ID;
  kind: BillKind;
  number: string; // bill / invoice number
  party: string; // vendor or client name
  amount: number;
  date: ISODate;
  attachment: Receipt | null;
  notes: string;
  createdById: ID;
  createdAt: ISODateTime;
}

/** `da` only on entries made before DA was worked out automatically; they are listed but no longer counted. */
export type ProjectCostType = "incentive" | "da" | "accommodation" | "travel" | "electricity" | "subcontract" | "hire" | "other";

/**
 * Direct project costs entered at any time: incentives, DA, accommodation, travel allowance,
 * electricity bills, sub-contract labour, crane hire and the like. All of them are company costs.
 */
export interface ProjectCost {
  id: ID;
  projectId: ID;
  type: ProjectCostType;
  description: string;
  amount: number;
  date: ISODate;
}

export type NotificationType =
  | "engineer_assigned"
  | "instrument_assigned"
  | "project_deadline"
  | "project_completion"
  | "project_created"
  | "idle_recorded";

export interface AppNotification {
  id: ID;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  createdAt: ISODateTime;
  /** Roles that should see this notification. */
  audienceRoles: Role[];
  /** Specific employees that should see it (in addition to roles). */
  audienceEmployeeIds: ID[];
  readBy: ID[]; // user ids
  /** Demo only: users who cleared it from their bell. The server leaves cleared ones out instead. */
  clearedBy?: ID[];
  dedupeKey?: string;
}

// ---------------------------------------------------------------- Annexure / BOQ

export interface BoqItem {
  id: ID;
  projectId: ID;
  srNo: string;
  description: string;
  uom: string;
  contractQty: number;
  rate: number;
}

/** Quantity executed against a BOQ item – from a daily log or a manual measurement. */
export interface BoqExecution {
  id: ID;
  projectId: ID;
  boqItemId: ID;
  date: ISODate;
  qty: number;
  remarks: string;
  dailyLogId: ID | null;
}

// ---------------------------------------------------------------- Daily work log

export type AttendanceStatus = "on_site" | "off_site" | "idle" | "weekly_off" | "holiday" | "leave";

export type IdleReason =
  | "Site not ready"
  | "Material unavailable"
  | "Client dependency"
  | "Equipment unavailable"
  | "Approval pending"
  | "Design issue"
  | "Weather"
  | "Other";

export interface AttendanceEntry {
  employeeId: ID;
  status: AttendanceStatus;
  /** Partial idle time (man-hours) for someone otherwise working. */
  idleHours: number;
  idleReason: IdleReason | null;
}

export interface DailyLog {
  id: ID;
  projectId: ID;
  date: ISODate;
  attendance: AttendanceEntry[];
  activities: string;
  remarks: string;
  createdById: ID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

// ---------------------------------------------------------------- Documents

export type DocumentType = "Work Order" | "Annexure / BOQ" | "Drawing" | "Measurement Sheet" | "Correspondence" | "Other";

export interface ProjectDocument {
  id: ID;
  projectId: ID;
  name: string;
  type: DocumentType;
  size: number;
  mimeType: string;
  uploadedById: ID;
  uploadedAt: ISODateTime;
}

export type ProjectionMethod = "performance" | "budget";

export interface AppSettings {
  companyName: string;
  /** Days before expected completion that triggers a deadline alert. */
  deadlineAlertDays: number;
  /** Working hours in one man-day – converts idle man-hours to idle man-days. */
  hoursPerManDay: number;
  /** How remaining cost is projected. */
  projectionMethod: ProjectionMethod;
  /** Margin below which projected profit is flagged. */
  targetMarginPct: number;
  /** Operation cost charged to every project, as a % of its work order value, in full from the start. */
  operationCostPct: number;
  /** Daily allowance in ₹ for each day an employee works on a project outside their base city. */
  daPerDay: number;
}

// ---------------------------------------------------------------- Change history

/** Kinds of record the change history follows (audit_log.entity on the server). */
export type AuditEntity =
  | "employee"
  | "login"
  | "project"
  | "client"
  | "assignment"
  | "boq_item"
  | "boq_execution"
  | "daily_log"
  | "expense"
  | "bill"
  | "project_cost"
  | "instrument"
  | "document"
  | "reviews"
  | "site_attendance"
  | "leave"
  | "project_plan"
  | "week_plan"
  | "settings";

export type AuditAction = "create" | "update" | "delete";

/** One field that changed. Ids are already replaced by the names they point to. */
export interface AuditChange {
  field: string;
  from: unknown;
  to: unknown;
}

/** One change someone made: who, when, which record, and the fields before and after. */
export interface AuditEntry {
  id: ID;
  at: ISODateTime;
  actorEmployeeId: ID | null;
  actorName: string;
  actorRole: string;
  entity: AuditEntity;
  entityId: string;
  entityLabel: string;
  projectId: ID | null;
  projectLabel: string | null;
  action: AuditAction;
  summary: string | null;
  changes: AuditChange[];
}

export interface HistoryQuery {
  entity?: AuditEntity | "";
  entityId?: string;
  projectId?: string;
  actorId?: string;
  action?: AuditAction | "";
  from?: ISODate;
  to?: ISODate;
  q?: string;
  /** `nextCursor` from the previous page. */
  before?: string;
  limit?: number;
}

export interface HistoryPage {
  entries: AuditEntry[];
  nextCursor: string | null;
}

// ---------------------------------------------------------------- Attendance tracker

/**
 * The attendance tracker page: one mark per person per day, with the site they worked at and their in and out times.
 * Kept apart from the attendance inside daily logs, so it never changes man-days or costs.
 */
export type AttendanceMarkStatus = "present" | "absent";

export interface AttendanceMark {
  id: ID;
  date: ISODate;
  employeeId: ID;
  status: AttendanceMarkStatus;
  /** The project site they worked at, or null. */
  projectId: ID | null;
  /** A place that is not a project ("Head office", "Store"); used when projectId is null. */
  otherSite: string;
  /** HH:MM, 24-hour. */
  inTime: string | null;
  outTime: string | null;
  remarks: string;
  recordedById: ID | null;
  updatedAt: ISODateTime;
}

export type AttendanceMarkInput = Pick<AttendanceMark, "employeeId" | "status" | "projectId" | "otherSite" | "inTime" | "outTime" | "remarks">;

export interface AttendanceQuery {
  from: ISODate;
  to: ISODate;
  employeeId?: ID;
  projectId?: ID;
  status?: AttendanceMarkStatus;
}
