import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { ReadScopeService } from '../auth/read-scope.js';
import { Audit } from '../audit/audit.js';
import { isoDate } from '../common/dates.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  isMonday,
  ProjectPlanInputSchema,
  WeekInputSchema,
  WeekQuerySchema,
  type ProjectPlanDto,
  type ProjectPlanInput,
  type WeekInput,
  type WeekPlanDto,
  type WeekQuery,
} from './planning.dto.js';
import { PlanningService } from './planning.service.js';

/** The planning page's future projects and week-wise plan. Everyone reads them; Admin and Lead change them. */
@Controller()
export class PlanningController {
  constructor(
    private readonly planning: PlanningService,
    private readonly scopes: ReadScopeService,
  ) {}

  /** GET /api/project-plans: planning details of the projects the caller can see. */
  @Get('project-plans')
  async listProjectPlans(@User() user: CurrentUser): Promise<ProjectPlanDto[]> {
    const scope = await this.scopes.for(user);
    return (await this.planning.listProjectPlans()).filter((p) => scope.sees(p.projectId));
  }

  /** PUT /api/project-plans/:projectId */
  @Allow('planning.manage')
  @Audit('project_plan', { param: 'projectId' })
  @Put('project-plans/:projectId')
  saveProjectPlan(
    @User() user: CurrentUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(ProjectPlanInputSchema)) body: ProjectPlanInput,
  ): Promise<ProjectPlanDto> {
    return this.planning.saveProjectPlan(projectId, body, user.employeeId);
  }

  /** GET /api/week-plans?from=…&to=…: a Site Lead sees only the people around their own projects. */
  @Get('week-plans')
  async listWeeks(@User() user: CurrentUser, @Query(new ZodValidationPipe(WeekQuerySchema)) q: WeekQuery): Promise<WeekPlanDto[]> {
    const visible = await this.scopes.visibleEmployeeIds(await this.scopes.for(user));
    const rows = await this.planning.listWeeks(q);
    return visible ? rows.filter((r) => visible.has(r.employeeId)) : rows;
  }

  /** PUT /api/week-plans/:weekStart (a Monday). The history shows the whole week before and after. */
  @Allow('planning.manage')
  @Audit('week_plan', { param: 'weekStart' })
  @Put('week-plans/:weekStart')
  saveWeek(
    @User() user: CurrentUser,
    @Param('weekStart', new ZodValidationPipe(isoDate)) weekStart: string,
    @Body(new ZodValidationPipe(WeekInputSchema)) body: WeekInput,
  ): Promise<WeekPlanDto[]> {
    if (!isMonday(weekStart)) throw new BadRequestException('A week starts on a Monday');
    return this.planning.saveWeek(weekStart, body, user.employeeId);
  }
}
