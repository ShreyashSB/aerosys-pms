import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { DB, type Database } from '../db/db.module.js';
import { assignments, dailyLogs, projects } from '../db/schema.js';
import type { CurrentUser } from './current-user.js';
import { can } from './permissions.js';

/**
 * What one signed-in person may *read*. Write routes are protected by
 * @Allow and @ProjectScope; this is the matching rule for GET routes, so a
 * site engineer's phone never receives contract values, wage rates or other
 * sites' logs, even though the web app would hide them anyway.
 *
 * - Without `project.viewAll` (Site Leads): only projects they are or were
 *   assigned to, and only the people on those projects.
 * - Without `expense.viewAll`: only expenses spent in their own name or on
 *   their own projects (a Site Lead sees what was spent on their sites).
 * - Without `finance.view`: no work order value, no instrument asset values.
 * - Without `finance.detail`: no budget, no bills, no project cost lines.
 *   Project totals come from GET /api/figures, already cut to the role.
 * - Without `rates.view`: employees' daily cost rates are blanked.
 * - Without `finance.view`, BOQ rates become each item's share of the BOQ
 *   (they add up to 100), so progress still works but no rupee figure leaves.
 * - Without `engineer.view`: no engineer reviews.
 *
 * Blanked numbers come back as 0 rather than being removed, so the web app's
 * types stay the same; the screens that would show them are hidden by role.
 */
export class ReadScope {
  constructor(
    readonly user: CurrentUser,
    /** null means every project. */
    private readonly projectIds: Set<string> | null,
  ) {}

  get finance() {
    return can(this.user.role, 'finance.view');
  }
  /** The cost breakdown: cost heads, expense and cost lines, bills, budget. */
  get detail() {
    return can(this.user.role, 'finance.detail');
  }
  /** How much of the figures this person may see (see engine/figures.ts). */
  get level(): 'full' | 'totals' | 'people' | 'none' {
    return this.detail ? 'full' : this.finance ? 'totals' : can(this.user.role, 'finance.people') ? 'people' : 'none';
  }
  /** People costs in rupees (HR): wages, DA, allowance lines, expense lines. */
  get people() {
    return this.detail || can(this.user.role, 'finance.people');
  }
  get rates() {
    return can(this.user.role, 'rates.view');
  }
  /** Null means every project; otherwise the ids of the projects this person is on. */
  get visibleProjectIds(): ReadonlySet<string> | null {
    return this.projectIds;
  }
  get expenses() {
    return can(this.user.role, 'expense.viewAll');
  }
  get instruments() {
    return can(this.user.role, 'instrument.viewAll');
  }
  get reviews() {
    return can(this.user.role, 'engineer.view');
  }

  sees(projectId: string): boolean {
    return this.projectIds === null || this.projectIds.has(projectId);
  }

  /** Keeps only rows of visible projects. */
  filter<T extends { projectId: string }>(rows: T[]): T[] {
    return this.projectIds === null ? rows : rows.filter((r) => this.projectIds!.has(r.projectId));
  }

  /** Keeps only the visible projects themselves. */
  filterProjects<T extends { id: string }>(projects: T[]): T[] {
    return this.projectIds === null ? projects : projects.filter((p) => this.projectIds!.has(p.id));
  }

  /** For GET /:id routes: someone else's project looks the same as a missing one. */
  assertSees(projectId: string, what = 'Project'): void {
    if (!this.sees(projectId)) throw new NotFoundException(`${what} not found`);
  }
}

@Injectable()
export class ReadScopeService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async for(user: CurrentUser): Promise<ReadScope> {
    if (can(user.role, 'project.viewAll')) return new ReadScope(user, null);
    const rows = await this.db.selectDistinct({ projectId: assignments.projectId }).from(assignments).where(eq(assignments.employeeId, user.employeeId));
    return new ReadScope(user, new Set(rows.map((r) => r.projectId)));
  }

  /**
   * The people someone without `project.viewAll` may see: themselves, everyone
   * on their projects' teams, those projects' managers and whoever wrote their
   * daily logs (so names show). Null means everyone.
   */
  async visibleEmployeeIds(scope: ReadScope): Promise<Set<string> | null> {
    const ids = scope.visibleProjectIds;
    if (ids === null) return null;
    const out = new Set<string>([scope.user.employeeId]);
    if (ids.size === 0) return out;
    const list = [...ids];
    const [team, managers, writers] = await Promise.all([
      this.db.selectDistinct({ id: assignments.employeeId }).from(assignments).where(inArray(assignments.projectId, list)),
      this.db.select({ id: projects.managerId }).from(projects).where(inArray(projects.id, list)),
      this.db.selectDistinct({ id: dailyLogs.createdById }).from(dailyLogs).where(inArray(dailyLogs.projectId, list)),
    ]);
    for (const r of [...team, ...managers, ...writers]) if (r.id) out.add(r.id);
    return out;
  }
}
