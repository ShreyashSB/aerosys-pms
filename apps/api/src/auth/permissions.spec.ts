import { ROLE_PERMISSIONS as WEB_ROLE_PERMISSIONS } from '../../../web/src/auth/permissions';
import { ROLE_PERMISSIONS, ROLES, can } from './permissions.js';

/** The web app hides what a role can't do; the API refuses it. Both lists must be the same. */
describe('permissions', () => {
  it('match the web app, role by role', () => {
    const sorted = (m: Record<string, string[]>) => Object.fromEntries(Object.entries(m).map(([role, list]) => [role, [...list].sort()]));
    expect(sorted(ROLE_PERMISSIONS)).toEqual(sorted(WEB_ROLE_PERMISSIONS));
  });

  it('gives a Site Lead only their instruments, and no project-wide view or money', () => {
    expect(ROLE_PERMISSIONS.site_engineer).toEqual(['instrument.view']);
  });

  it('lets only Admin manage logins', () => {
    expect(ROLES.filter((r) => can(r, 'user.manage'))).toEqual(['management']);
  });

  it('lets Admin and HR add and edit employees', () => {
    expect(ROLES.filter((r) => can(r, 'employee.manage'))).toEqual(['management', 'hr']);
  });

  it('keeps project money away from HR', () => {
    for (const p of ['finance.view', 'expense.viewAll', 'bill.manage', 'report.view', 'history.view'] as const) expect(can('hr', p)).toBe(false);
  });

  it('shows every project to every role except Site Leads', () => {
    expect(ROLES.filter((r) => !can(r, 'project.viewAll'))).toEqual(['site_engineer']);
  });

  it('lets Management and Accounts record expenses, bills and invoices', () => {
    for (const p of ['expense.create', 'bill.manage'] as const) {
      expect(ROLES.filter((r) => can(r, p))).toEqual(['management', 'accounts']);
    }
  });

  it('gives Management every permission any other role has', () => {
    const all = new Set(Object.values(ROLE_PERMISSIONS).flat());
    expect([...all].filter((p) => !can('management', p))).toEqual([]);
  });

  it('lets Management, PMs and Accounts add incentives, allowances and other project costs', () => {
    expect(ROLES.filter((r) => can(r, 'project.costs.edit'))).toEqual(['management', 'project_manager', 'accounts']);
  });
});
