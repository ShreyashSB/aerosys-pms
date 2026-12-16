/**
 * Who may do what. The same table as the web app's
 * apps/web/src/auth/permissions.ts; permissions.spec.ts fails if they drift.
 * The web uses it to hide buttons; the API uses it to refuse requests,
 * which is what actually protects the data.
 */
/**
 * The client's names (Aerosys RBAC document, Dec 2026): management is Admin,
 * project_manager is Lead, site_engineer is Site Lead; accounts and hr keep
 * their names. The codes stay as they are so existing logins carry over.
 */
export const ROLES = ['management', 'project_manager', 'site_engineer', 'accounts', 'hr'] as const;
export type Role = (typeof ROLES)[number];

export type Permission =
  | 'dashboard.portfolio' // the company-wide dashboard; without it, the "my sites" one
  | 'project.viewAll' // every project; without it, only projects you are on the team of
  | 'project.create'
  | 'project.edit'
  | 'project.status' // change a project's status and city
  | 'project.delete'
  | 'project.assign'
  | 'project.costs.edit'
  | 'finance.view' // per project: work order value, BOQ rates, revenue, total cost, profit or loss
  | 'finance.detail' // the cost breakdown behind those totals: cost heads, expense and cost lines, bills, budget
  | 'finance.people' // people costs in rupees: wages, DA, incentives and other allowances, expense lines
  | 'manpower.share' // each project's share of the portfolio's manpower cost, total cost and revenue, as a %
  | 'rates.view'
  | 'boq.edit'
  | 'log.create'
  | 'document.upload'
  | 'expense.viewAll' // every expense; without it, only those spent in your own name
  | 'expense.create' // Management and Accounts: a recorded expense counts at once, there is no approval step
  | 'instrument.view'
  | 'instrument.viewAll' // every instrument; without it, those in the store and those at your own sites
  | 'instrument.manage'
  | 'engineer.view'
  | 'engineer.manage'
  | 'employee.view'
  | 'employee.manage' // add and edit employees, their rates and base locations
  | 'report.view'
  | 'engineer.review'
  | 'bill.manage'
  | 'attendance.track' // the attendance tracker page: see and mark who was present, where and when
  | 'history.view' // the change history: who changed what, and when
  | 'user.manage' // logins: create them, change roles, reset passwords, switch them off (Admin only)
  | 'budget.view' // each project's expense budget left (allotted expenses less expenses to date): Admin, Lead, Site Lead
  | 'leave.manage' // record and remove leave on the planning page
  | 'planning.manage' // future projects' planning details and the week-wise plan: Admin and Lead
  | 'settings.manage';

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  // Admin: everything any other role can do.
  management: [
    'dashboard.portfolio', 'project.viewAll', 'project.create', 'project.edit', 'project.status', 'project.delete',
    'project.assign', 'finance.view', 'finance.detail', 'finance.people', 'rates.view', 'manpower.share',
    'expense.viewAll',
    'instrument.view', 'instrument.viewAll', 'instrument.manage', 'engineer.view', 'engineer.manage',
    'employee.view', 'employee.manage', 'report.view', 'settings.manage', 'boq.edit', 'log.create', 'document.upload',
    'engineer.review', 'history.view', 'attendance.track', 'project.costs.edit',
    'expense.create', 'bill.manage', 'user.manage', 'budget.view', 'leave.manage', 'planning.manage',
  ],
  // Lead: every project with its revenue, total cost and profit, but no cost breakdown, rates or budget.
  // Changes only on projects they manage.
  project_manager: [
    'dashboard.portfolio', 'project.viewAll', 'project.edit', 'project.status', 'project.assign', 'finance.view',
    'instrument.view', 'instrument.viewAll', 'instrument.manage', 'engineer.view', 'boq.edit', 'log.create', 'document.upload',
    'engineer.review', 'attendance.track', 'report.view', 'budget.view', 'leave.manage', 'planning.manage',
  ],
  // Site Lead: assigned projects only; their sites' expenses, but no other money. Writes the daily logs
  // on their sites and reviews their team.
  site_engineer: ['instrument.view', 'engineer.review', 'budget.view', 'log.create'],
  // Accounts: records expenses, vendor bills and client invoices; sees progress, not project totals.
  accounts: [
    'dashboard.portfolio', 'project.viewAll', 'project.costs.edit', 'bill.manage',
    'expense.viewAll', 'expense.create',
    'employee.view', 'document.upload', 'attendance.track',
  ],
  // HR: employees, their rates, DA, allowances and expenses in rupees; a project's cost and revenue only as a %.
  hr: [
    'dashboard.portfolio', 'project.viewAll', 'manpower.share', 'report.view', 'finance.people', 'expense.viewAll',
    'employee.view', 'employee.manage', 'rates.view', 'engineer.view', 'attendance.track', 'leave.manage',
  ],
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
