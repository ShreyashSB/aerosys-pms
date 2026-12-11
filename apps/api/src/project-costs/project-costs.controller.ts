import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { isAllowanceCost } from '../engine/assumptions.js';
import type { ProjectCostType } from '../engine/models.js';
import { ReadScopeService } from '../auth/read-scope.js';
import { can } from '../auth/permissions.js';
import { ProjectScope } from '../auth/project-access.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import type { ProjectCost } from '../db/schema.js';
import { ProjectCostInputSchema, type ProjectCostInput } from './project-costs.dto.js';
import { ProjectCostsService } from './project-costs.service.js';
import { Audit } from '../audit/audit.js';

@Controller()
export class ProjectCostsController {
  constructor(
    private readonly costs: ProjectCostsService,
    private readonly scopes: ReadScopeService,
  ) {}

  /** GET /api/project-costs?projectId=… */
  @Get('project-costs')
  async list(@User() user: CurrentUser, @Query('projectId', new ParseUUIDPipe({ optional: true })) projectId?: string): Promise<ProjectCost[]> {
    const scope = await this.scopes.for(user);
    // Admin sees every line; Accounts sees the lines it records so it can correct them.
    if (scope.detail || can(user.role, 'project.costs.edit')) return scope.filter(await this.costs.list(projectId));
    // HR sees the people costs (incentives, accommodation, travel, electricity), not sub-contract or hire.
    if (scope.people) return scope.filter(await this.costs.list(projectId)).filter((c) => isAllowanceCost(c.type as ProjectCostType));
    return [];
  }

  /** POST /api/projects/:projectId/costs */
  @Allow('project.costs.edit')
  @ProjectScope('projectId', 'projects')
  @Audit('project_cost')
  @Post('projects/:projectId/costs')
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(ProjectCostInputSchema)) body: ProjectCostInput,
  ): Promise<ProjectCost> {
    return this.costs.create(projectId, body);
  }

  /** DELETE /api/project-costs/:id (204) */
  @Allow('project.costs.edit')
  @ProjectScope('id', 'projectCosts')
  @Audit('project_cost', { param: 'id' })
  @Delete('project-costs/:id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.costs.remove(id);
  }
}
