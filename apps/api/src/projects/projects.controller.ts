import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { ReadScopeService } from '../auth/read-scope.js';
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
    return scope.filterProjects(await this.projects.list()).map((p) => withoutFinance(p, scope.finance));
  }

  /** GET /api/projects/:id */
  @Get(':id')
  async get(@User() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string): Promise<ProjectDto> {
    const scope = await this.scopes.for(user);
    scope.assertSees(id);
    return withoutFinance(await this.projects.get(id), scope.finance);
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
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ProjectInputSchema)) body: ProjectInput,
  ): Promise<ProjectDto> {
    return this.projects.update(id, body);
  }

  /** PATCH /api/projects/:id/status  { "status": "on_hold" } */
  @Allow('project.edit')
  @ProjectScope('id', 'projects')
  @Audit('project', { param: 'id' })
  @Patch(':id/status')
  setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ProjectStatusSchema)) body: { status: ProjectDto['status'] },
  ): Promise<ProjectDto> {
    return this.projects.setStatus(id, body.status);
  }

  /** PATCH /api/projects/:id/location  { "country": "India", "state": "Maharashtra", "city": "Pune" } */
  @Allow('project.edit')
  @ProjectScope('id', 'projects')
  @Audit('project', { param: 'id' })
  @Patch(':id/location')
  setLocation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ProjectLocationSchema)) body: ProjectLocation,
  ): Promise<ProjectDto> {
    return this.projects.setLocation(id, body);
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

/** Contract value, budget and cost rates are blanked for roles without `finance.view`. */
function withoutFinance(p: ProjectDto, finance: boolean): ProjectDto {
  return finance ? p : { ...p, contractValue: 0, estimatedCost: 0, allottedExpenses: 0, operationalCostPerManDay: 0, miscPct: 0 };
}
