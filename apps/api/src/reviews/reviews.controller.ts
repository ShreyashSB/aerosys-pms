import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { can } from '../auth/permissions.js';
import { ReadScopeService } from '../auth/read-scope.js';
import { ProjectScope } from '../auth/project-access.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import type { EngineerReview } from '../db/schema.js';
import { ReviewsInputSchema, type ReviewsInput } from './reviews.dto.js';
import { ReviewsService } from './reviews.service.js';
import { Audit } from '../audit/audit.js';

const optionalUuid = new ParseUUIDPipe({ optional: true });

@Controller()
export class ReviewsController {
  constructor(
    private readonly reviews: ReviewsService,
    private readonly scopes: ReadScopeService,
  ) {}

  /** GET /api/engineer-reviews?projectId=… or ?employeeId=… */
  @Get('engineer-reviews')
  async list(
    @User() user: CurrentUser,
    @Query('projectId', optionalUuid) projectId?: string,
    @Query('employeeId', optionalUuid) employeeId?: string,
  ): Promise<EngineerReview[]> {
    const scope = await this.scopes.for(user);
    if (scope.reviews) return scope.filter(await this.reviews.list({ projectId, employeeId }));
    // A Site Lead reviews their team: they see their projects' reviews, but not the ones about themselves.
    if (can(user.role, 'engineer.review')) return scope.filter(await this.reviews.list({ projectId, employeeId })).filter((r) => r.employeeId !== user.employeeId);
    return [];
  }

  /** PUT /api/projects/:projectId/reviews */
  @Allow('engineer.review')
  @ProjectScope('projectId', 'projects')
  @Audit('reviews', { param: 'projectId' })
  @Put('projects/:projectId/reviews')
  save(
    @User() user: CurrentUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(ReviewsInputSchema)) body: ReviewsInput,
  ): Promise<EngineerReview[]> {
    if (body.reviews.some((r) => r.employeeId === user.employeeId)) throw new ForbiddenException('You cannot review yourself');
    return this.reviews.saveForProject(projectId, body, user.employeeId);
  }
}
