import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gte, inArray, lte } from 'drizzle-orm';
import { DB, type Database } from '../db/db.module.js';
import { employees, projectPlans, projects, weekPlans, type ProjectPlanRow, type WeekPlanRow } from '../db/schema.js';
import type { ProjectPlanDto, ProjectPlanInput, WeekInput, WeekPlanDto, WeekQuery } from './planning.dto.js';

const planDto = (r: ProjectPlanRow): ProjectPlanDto => ({
  projectId: r.projectId,
  stage: r.stage as ProjectPlanDto['stage'],
  comment: r.comment,
  needEngineers: r.needEngineers,
  needTechnicians: r.needTechnicians,
  needInstruments: r.needInstruments,
  budgetChecked: r.budgetChecked,
  scopeChecked: r.scopeChecked,
  updatedById: r.updatedById,
  updatedAt: r.updatedAt.toISOString(),
});

const weekDto = (r: WeekPlanRow): WeekPlanDto => ({
  id: r.id,
  weekStart: r.weekStart,
  employeeId: r.employeeId,
  projectId: r.projectId,
  otherSite: r.otherSite,
  note: r.note,
  recordedById: r.recordedById,
  updatedAt: r.updatedAt.toISOString(),
});

@Injectable()
export class PlanningService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async listProjectPlans(): Promise<ProjectPlanDto[]> {
    return (await this.db.select().from(projectPlans)).map(planDto);
  }

  /** Adds or replaces a project's planning details. */
  async saveProjectPlan(projectId: string, input: ProjectPlanInput, updatedById: string): Promise<ProjectPlanDto> {
    const [p] = await this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId));
    if (!p) throw new NotFoundException('Project not found');
    const values = { ...input, updatedById, updatedAt: new Date() };
    const [row] = await this.db
      .insert(projectPlans)
      .values({ projectId, ...values })
      .onConflictDoUpdate({ target: projectPlans.projectId, set: values })
      .returning();
    return planDto(row);
  }

  async listWeeks(q: WeekQuery): Promise<WeekPlanDto[]> {
    const rows = await this.db
      .select()
      .from(weekPlans)
      .where(and(gte(weekPlans.weekStart, q.from), lte(weekPlans.weekStart, q.to)))
      .orderBy(asc(weekPlans.weekStart));
    return rows.map(weekDto);
  }

  /** Saves a week in one go: each listed person's site is added or replaced, and `clear` removes their plan. */
  async saveWeek(weekStart: string, input: WeekInput, recordedById: string): Promise<WeekPlanDto[]> {
    await this.db.transaction(async (tx) => {
      const empIds = [...new Set(input.entries.map((e) => e.employeeId))];
      if (empIds.length) {
        const found = await tx.select({ id: employees.id }).from(employees).where(inArray(employees.id, empIds));
        if (found.length !== empIds.length) throw new BadRequestException('Employee not found');
      }
      const projectIds = [...new Set(input.entries.flatMap((e) => (e.projectId ? [e.projectId] : [])))];
      if (projectIds.length) {
        const found = await tx.select({ id: projects.id }).from(projects).where(inArray(projects.id, projectIds));
        if (found.length !== projectIds.length) throw new BadRequestException('Project not found');
      }
      if (input.clear.length) await tx.delete(weekPlans).where(and(eq(weekPlans.weekStart, weekStart), inArray(weekPlans.employeeId, input.clear)));
      for (const e of input.entries) {
        const values = { projectId: e.projectId, otherSite: e.projectId ? '' : e.otherSite, note: e.note, recordedById, updatedAt: new Date() };
        await tx
          .insert(weekPlans)
          .values({ weekStart, employeeId: e.employeeId, ...values })
          .onConflictDoUpdate({ target: [weekPlans.employeeId, weekPlans.weekStart], set: values });
      }
    });
    return this.listWeeks({ from: weekStart, to: weekStart });
  }
}
