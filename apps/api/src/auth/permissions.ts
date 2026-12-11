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
  | 'project.delete'
  | 'project.assign'
  | 'project.costs.edit'
  | 'finance.view'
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
  | 'settings.manage';

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  // Admin: everything any other role can do (permissions.spec.ts checks it).
  management: [
    'dashboard.portfolio', 'project.viewAll', 'project.create', 'project.edit', 'project.delete',
    'project.assign', 'finance.view', 'rates.view',
    'expense.viewAll',
    'instrument.view', 'instrument.viewAll', 'instrument.manage', 'engineer.view', 'engineer.manage',
    'employee.view', 'employee.manage', 'report.view', 'settings.manage', 'boq.edit', 'log.create', 'document.upload',
    'engineer.review', 'history.view', 'attendance.track', 'project.costs.edit',
    'expense.create', 'bill.manage', 'user.manage',
  ],
  // Lead: sees every project; changes are still limited to projects they manage (@ProjectScope).
  project_manager: [
    'dashboard.portfolio', 'project.viewAll', 'project.edit', 'project.assign', 'finance.view',
    // Until profit and loss is worked out on the server, a Lead's screens add up the expense lines themselves.
    'expense.viewAll',
    'instrument.view', 'instrument.viewAll', 'instrument.manage', 'engineer.view', 'boq.edit', 'log.create', 'document.upload',
    'rates.view', 'engineer.review', 'history.view', 'attendance.track',
    // Incentives, DA, accommodation, travel, electricity and other direct costs, on their own projects only (@ProjectScope).
    'project.costs.edit',
  ],
  // Site Lead: assigned projects only, no money.
  site_engineer: ['instrument.view'],
  accounts: [
    'dashboard.portfolio', 'project.viewAll', 'project.costs.edit', 'finance.view', 'rates.view',
    // instrument.viewAll: instrument costs count in profit and loss, which the browser still adds up.
    'expense.viewAll', 'expense.create', 'instrument.viewAll',
    'employee.view', 'report.view', 'document.upload', 'bill.manage', 'history.view', 'attendance.track',
  ],
  // HR: employees, their rates and attendance; every project, but no project money.
  hr: [
    'dashboard.portfolio', 'project.viewAll',
    'employee.view', 'employee.manage', 'rates.view', 'engineer.view', 'attendance.track',
  ],
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
