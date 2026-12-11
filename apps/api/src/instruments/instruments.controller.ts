import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { ReadScopeService, type ReadScope } from '../auth/read-scope.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import type { InstrumentDeployment } from '../db/schema.js';
import {
  DeploymentQuerySchema,
  InstrumentInputSchema,
  IssueInputSchema,
  ReturnInputSchema,
  StatusInputSchema,
  type DeploymentQuery,
  type InstrumentDto,
  type InstrumentInput,
  type IssueInput,
  type ReturnInput,
  type StatusInput,
} from './instruments.dto.js';
import { InstrumentsService } from './instruments.service.js';
import { Audit } from '../audit/audit.js';

@Controller()
export class InstrumentsController {
  constructor(
    private readonly instruments: InstrumentsService,
    private readonly scopes: ReadScopeService,
  ) {}

  /** GET /api/instruments */
  @Get('instruments')
  async list(@User() user: CurrentUser): Promise<InstrumentDto[]> {
    const scope = await this.scopes.for(user);
    return (await this.instruments.list()).filter((i) => visible(i, scope)).map((i) => withoutValue(i, scope.finance));
  }

  /** GET /api/instruments/:id */
  @Get('instruments/:id')
  async get(@User() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string): Promise<InstrumentDto> {
    const scope = await this.scopes.for(user);
    const instrument = await this.instruments.get(id);
    if (!visible(instrument, scope)) throw new NotFoundException('Instrument not found');
    return withoutValue(instrument, scope.finance);
  }

  /** POST /api/instruments */
  @Allow('instrument.manage')
  @Audit('instrument')
  @Post('instruments')
  create(@Body(new ZodValidationPipe(InstrumentInputSchema)) body: InstrumentInput): Promise<InstrumentDto> {
    return this.instruments.create(body);
  }

  /** PUT /api/instruments/:id */
  @Allow('instrument.manage')
  @Audit('instrument', { param: 'id' })
  @Put('instruments/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(InstrumentInputSchema)) body: InstrumentInput): Promise<InstrumentDto> {
    return this.instruments.update(id, body);
  }

  /** POST /api/instruments/:id/assign */
  @Allow('instrument.manage')
  @Audit('instrument', { param: 'id', summary: 'Sent to a project' })
  @Post('instruments/:id/assign')
  assign(
    @User() user: CurrentUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(IssueInputSchema)) body: IssueInput,
  ): Promise<InstrumentDto> {
    return this.instruments.assign(id, body, user);
  }

  /** POST /api/instruments/:id/return */
  @Allow('instrument.manage')
  @Audit('instrument', { param: 'id', summary: 'Returned to the store' })
  @Post('instruments/:id/return')
  returnInstrument(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(ReturnInputSchema)) body: ReturnInput): Promise<InstrumentDto> {
    return this.instruments.returnInstrument(id, body);
  }

  /** PATCH /api/instruments/:id/status */
  @Allow('instrument.manage')
  @Audit('instrument', { param: 'id' })
  @Patch('instruments/:id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(StatusInputSchema)) body: StatusInput): Promise<InstrumentDto> {
    return this.instruments.setStatus(id, body);
  }

  /** GET /api/instrument-deployments?projectId=…&instrumentId=… */
  @Get('instrument-deployments')
  async listDeployments(@User() user: CurrentUser, @Query(new ZodValidationPipe(DeploymentQuerySchema)) q: DeploymentQuery): Promise<InstrumentDeployment[]> {
    return (await this.scopes.for(user)).filter(await this.instruments.listDeployments(q));
  }
}

/** Without instrument.viewAll: those in the store, those at your own sites and those issued to you. */
function visible(i: InstrumentDto, scope: ReadScope): boolean {
  if (scope.instruments) return true;
  return i.status === 'available' || i.assignedEngineerId === scope.user.employeeId || (!!i.assignedProjectId && scope.sees(i.assignedProjectId));
}

/** An instrument's asset value is blanked for roles without `finance.view`. */
function withoutValue(i: InstrumentDto, finance: boolean): InstrumentDto {
  return finance ? i : { ...i, assetValue: 0 };
}
