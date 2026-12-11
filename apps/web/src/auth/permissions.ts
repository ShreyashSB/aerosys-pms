import type { Project, ProjectAssignment, Role, User } from "@/types/models";

export type Permission =
  | "dashboard.portfolio" // company-wide dashboard; without it, the "my sites" one
  | "project.viewAll" // every project; without it, only projects you are on the team of
  | "project.create"
  | "project.edit"
  | "project.delete"
  | "project.assign"
  | "project.costs.edit" // incentives, allowances and other direct costs (Accounts, Management, a PM on own projects)
  | "finance.view" // contract value, costs, profit
  | "rates.view" // employee daily cost rates & wages
  | "boq.edit"
  | "log.create"
  | "document.upload"
  | "expense.viewAll" // every expense; without it, only those spent in your own name
  | "expense.create" // record an expense (Management and Accounts: recorded expenses count at once, no approval step)
  | "instrument.view"
  | "instrument.viewAll" // every instrument; without it, those in the store and those at your own sites
  | "instrument.manage"
  | "engineer.view"
  | "engineer.manage"
  | "employee.view"
  | "employee.manage" // add and edit employees, their rates and base locations
  | "report.view"
  | "engineer.review" // rate engineers when a project closes
  | "bill.manage" // add vendor bills and client invoices to a project (Management and Accounts)
  | "attendance.track" // the attendance tracker page: see and mark who was present, where and when
  | "history.view" // the change history: who changed what, and when
  | "user.manage" // logins: create them, change roles, reset passwords, switch them off (Admin only)
  | "settings.manage";

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  // Admin: everything any other role can do.
  management: [
    "dashboard.portfolio", "project.viewAll", "project.create", "project.edit", "project.delete",
    "project.assign", "finance.view", "rates.view",
    "expense.viewAll",
    "instrument.view", "instrument.viewAll", "instrument.manage", "engineer.view", "engineer.manage",
    "employee.view", "employee.manage", "report.view", "settings.manage", "boq.edit", "log.create", "document.upload",
    "engineer.review", "history.view", "attendance.track", "project.costs.edit",
    "expense.create", "bill.manage", "user.manage",
  ],
  // Lead: sees every project; changes only on projects they manage.
  project_manager: [
    "dashboard.portfolio", "project.viewAll", "project.edit", "project.assign", "finance.view",
    "expense.viewAll",
    "instrument.view", "instrument.viewAll", "instrument.manage", "engineer.view", "boq.edit", "log.create", "document.upload",
    "rates.view", "engineer.review", "history.view", "attendance.track", "project.costs.edit",
  ],
  // Site Lead: assigned projects only, no money.
  site_engineer: ["instrument.view"],
  accounts: [
    "dashboard.portfolio", "project.viewAll", "project.costs.edit", "finance.view", "rates.view",
    // instrument.viewAll: instrument costs count in profit and loss, which the browser still adds up.
    "expense.viewAll", "expense.create", "instrument.viewAll",
    "employee.view", "report.view", "document.upload", "bill.manage", "history.view", "attendance.track",
  ],
  // HR: employees, their rates and attendance; every project, but no project money.
  hr: [
    "dashboard.portfolio", "project.viewAll",
    "employee.view", "employee.manage", "rates.view", "engineer.view", "attendance.track",
  ],
};

/** The client's names for the roles; the codes behind them stay the same. */
export const ROLE_LABELS: Record<Role, string> = {
  management: "Admin",
  project_manager: "Lead",
  site_engineer: "Site Lead",
  accounts: "Accounts",
  hr: "HR",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  management: "Full access: everything any other role can see or do, including logins.",
  project_manager: "All projects; team assignments, daily logs, BOQ and instruments on the projects they manage.",
  site_engineer: "Assigned projects only: progress and instruments, no money.",
  accounts: "Records expenses, bills, invoices and project costs; financial reports.",
  hr: "Employees, their rates and base locations, and attendance. No project money.",
};

export function can(role: Role, permission: Permission) {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Row-level scoping of projects for the current user.
 * - With project.viewAll (Admin, Lead, Accounts, HR): all projects
 * - Site Lead: projects they are (or were) assigned to
 */
export function scopeProjects(user: User, projects: Project[], assignments: ProjectAssignment[]): Project[] {
  if (can(user.role, "project.viewAll")) return projects;
  const mine = new Set(assignments.filter((a) => a.employeeId === user.employeeId).map((a) => a.projectId));
  return projects.filter((p) => mine.has(p.id));
}

/** Whether the user can act (edit / approve / assign) on a specific project. */
export function canManageProject(user: User, project: Project) {
  if (user.role === "management") return true;
  return user.role === "project_manager" && project.managerId === user.employeeId;
}
