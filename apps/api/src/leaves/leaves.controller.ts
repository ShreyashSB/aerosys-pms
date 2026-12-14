import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { ReadScopeService } from '../auth/read-scope.js';
import { Audit } from '../audit/audit.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LeaveInputSchema, LeaveQuerySchema, type LeaveDto, type LeaveInput, type LeaveQuery } from './leaves.dto.js';
import { LeavesService } from './leaves.service.js';

/** Leave for the planning page: who is off and when. Everyone can see it; Admin, Lead and HR record it. */
@Controller('leaves')
export class LeavesController {
  constructor(
    private readonly leaves: LeavesService,
    private readonly scopes: ReadScopeService,
  ) {}

  /** GET /api/leaves?from=…&to=…: a Site Lead sees only the people around their own projects. */
  @Get()
  async list(@User() user: CurrentUser, @Query(new ZodValidationPipe(LeaveQuerySchema)) q: LeaveQuery): Promise<LeaveDto[]> {
    const visible = await this.scopes.visibleEmployeeIds(await this.scopes.for(user));
    const rows = await this.leaves.list(q);
    return visible ? rows.filter((l) => visible.has(l.employeeId)) : rows;
  }

  /** POST /api/leaves */
  @Allow('leave.manage')
  @Audit('leave')
  @Post()
  create(@User() user: CurrentUser, @Body(new ZodValidationPipe(LeaveInputSchema)) body: LeaveInput): Promise<LeaveDto> {
    return this.leaves.create(body, user.employeeId);
  }

  /** DELETE /api/leaves/:id (204) */
  @Allow('leave.manage')
  @Audit('leave', { param: 'id' })
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.leaves.remove(id);
  }
}
