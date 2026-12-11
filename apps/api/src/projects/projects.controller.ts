import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { ReadScopeService, type ReadScope } from '../auth/read-scope.js';
import { can } from '../auth/permissions.js';
import { ProjectScope } from '../auth/project-access.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ProjectInputSchema, ProjectLocationSchema, ProjectStatusSchema, type ProjectDto, type ProjectInput, type ProjectLocation } from './projects.dto.js';
import { ProjectsService } from './projects.service.js';
import { Audit } from '../audit/audit.js';

@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly scopes: ReadScopeService,
  ) {}

  /** GET /api/projects */
  @Get()
  async list(@User() user: CurrentUser): Promise<ProjectDto[]> {
    const scope = await this.scopes.for(user);
    return scope.filterProjects(await this.projects.list()).map((p) => withoutFinance(p, scope));
  }

  /** GET /api/projects/:id */
  @Get(':id')
  async get(@User() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string): Promise<ProjectDto> {
    const scope = await this.scopes.for(user);
    scope.assertSees(id);
    return withoutFinance(await this.projects.get(id), scope);
  }

  /** POST /api/projects */
  @Allow('project.create')
  @Audit('project')
  @Post()
  create(@Body(new ZodValidationPipe(ProjectInputSchema)) body: ProjectInput): Promise<ProjectDto> {
    return this.projects.create(body);
  }

  /** PUT /api/projects/:id */
  @Allow('project.edit')
  @ProjectScope('id', 'projects')
  @Audit('project', { param: 'id' })
  @Put(':id')
  async update(
    @User() user: CurrentUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ProjectInputSchema)) body: ProjectInput,
  ): Promise<ProjectDto> {
    // A Lead's form never had the budget (it arrives blanked), so keep what is stored rather than save zeros.
    if (!can(user.role, 'finance.detail')) {
      const current = await this.projects.get(id);
      body = { ...body, estimatedCost: current.estimatedCost, allottedExpenses: current.allottedExpenses, miscPct: current.miscPct };
    }
    return withoutFinance(await this.projects.update(id, body), await this.scopes.for(user));
  }

  /** PATCH /api/projects/:id/status  { "status": "on_hold" } */
  @Allow('project.status')
  @ProjectScope('id', 'projects')
  @Audit('project', { param: 'id' })
  @Patch(':id/status')
  async setStatus(
    @User() user: CurrentUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ProjectStatusSchema)) body: { status: ProjectDto['status'] },
  ): Promise<ProjectDto> {
    return withoutFinance(await this.projects.setStatus(id, body.status), await this.scopes.for(user));
  }

  /** PATCH /api/projects/:id/location  { "country": "India", "state": "Maharashtra", "city": "Pune" } */
  @Allow('project.status')
  @ProjectScope('id', 'projects')
  @Audit('project', { param: 'id' })
  @Patch(':id/location')
  async setLocation(
    @User() user: CurrentUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ProjectLocationSchema)) body: ProjectLocation,
  ): Promise<ProjectDto> {
    return withoutFinance(await this.projects.setLocation(id, body), await this.scopes.for(user));
  }

  /** DELETE /api/projects/:id → 204 No Content */
  @Allow('project.delete')
  @ProjectScope('id', 'projects')
  @Audit('project', { param: 'id' })
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.projects.remove(id);
  }
}

/** Budget fields are blanked without `finance.detail`, and the work order value too without `finance.view`. */
function withoutFinance(p: ProjectDto, scope: ReadScope): ProjectDto {
  if (scope.detail) return p;
  const budgetless = { ...p, estimatedCost: 0, allottedExpenses: 0, operationalCostPerManDay: 0, miscPct: 0 };
  return scope.finance ? budgetless : { ...budgetless, contractValue: 0 };
}
