import type { FinanceLevel } from "@/domain/figures";
import type { Project, ProjectAssignment, Role, User } from "@/types/models";

export type Permission =
  | "dashboard.portfolio" // company-wide dashboard; without it, the "my sites" one
  | "project.viewAll" // every project; without it, only projects you are on the team of
  | "project.create"
  | "project.edit"
  | "project.status" // change a project's status and city
  | "project.delete"
  | "project.assign"
  | "project.costs.edit" // incentives, allowances and other direct costs (Accounts, Management, a PM on own projects)
  | "finance.view" // per project: work order value, BOQ rates, revenue, total cost, profit or loss
  | "finance.detail" // the cost breakdown behind those totals: cost heads, expense and cost lines, bills, budget
  | "finance.people" // people costs in rupees: wages, DA, incentives and other allowances, expense lines
  | "manpower.share" // each project's share of the portfolio's manpower cost, total cost and revenue, as a %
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
  | "budget.view" // each project's expense budget left (allotted expenses less expenses to date): Admin, Lead, Site Lead
  | "leave.manage" // record and remove leave on the planning page
  | "planning.manage" // future projects' planning details and the week-wise plan: Admin and Lead
  | "settings.manage";

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  // Admin: everything any other role can do.
  management: [
    "dashboard.portfolio", "project.viewAll", "project.create", "project.edit", "project.status", "project.delete",
    "project.assign", "finance.view", "finance.detail", "finance.people", "rates.view", "manpower.share",
    "expense.viewAll",
    "instrument.view", "instrument.viewAll", "instrument.manage", "engineer.view", "engineer.manage",
    "employee.view", "employee.manage", "report.view", "settings.manage", "boq.edit", "log.create", "document.upload",
    "engineer.review", "history.view", "attendance.track", "project.costs.edit",
    "expense.create", "bill.manage", "user.manage", "budget.view", "leave.manage", "planning.manage",
  ],
  // Lead: every project with its revenue, total cost and profit, but no cost breakdown, rates or budget.
  // Changes only on projects they manage.
  project_manager: [
    "dashboard.portfolio", "project.viewAll", "project.edit", "project.status", "project.assign", "finance.view",
    "instrument.view", "instrument.viewAll", "instrument.manage", "engineer.view", "boq.edit", "log.create", "document.upload",
    "engineer.review", "attendance.track", "report.view", "budget.view", "leave.manage", "planning.manage",
  ],
  // Site Lead: assigned projects only; their sites' expenses, but no other money. Writes the daily logs
  // on their sites and reviews their team.
  site_engineer: ["instrument.view", "engineer.review", "budget.view", "log.create"],
  // Accounts: records expenses, vendor bills and client invoices; sees progress, not project totals.
  accounts: [
    "dashboard.portfolio", "project.viewAll", "project.costs.edit", "bill.manage",
    "expense.viewAll", "expense.create",
    "employee.view", "document.upload", "attendance.track",
  ],
  // HR: employees, their rates, DA, allowances and expenses in rupees; a project's cost and revenue only as a %.
  hr: [
    "dashboard.portfolio", "project.viewAll", "manpower.share", "report.view", "finance.people", "expense.viewAll",
    "employee.view", "employee.manage", "rates.view", "engineer.view", "attendance.track", "leave.manage",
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
  site_engineer: "Assigned projects only: daily logs, progress, budget left and instruments; no other money.",
  accounts: "Records expenses, bills, invoices and project costs; financial reports.",
  hr: "Employees, their rates and base locations, and attendance. No project money.",
};

export function can(role: Role, permission: Permission) {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** How much of the project figures a role sees (see domain/figures.ts); the API uses the same rule. */
export function financeLevel(role: Role): FinanceLevel {
  return can(role, "finance.detail") ? "full" : can(role, "finance.view") ? "totals" : can(role, "finance.people") ? "people" : "none";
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
