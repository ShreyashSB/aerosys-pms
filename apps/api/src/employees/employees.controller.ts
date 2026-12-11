import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { ReadScopeService } from '../auth/read-scope.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import type { Employee } from '../db/schema.js';
import { BaseLocationSchema, EmployeeInputSchema, type BaseLocationInput, type EmployeeInput } from './employees.dto.js';
import { EmployeesService } from './employees.service.js';
import { Audit } from '../audit/audit.js';

@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly scopes: ReadScopeService,
  ) {}

  /** GET /api/employees */
  @Get()
  async list(@User() user: CurrentUser): Promise<Employee[]> {
    const scope = await this.scopes.for(user);
    // A Site Lead sees only the people around their own projects.
    const visible = await this.scopes.visibleEmployeeIds(scope);
    const rows = await this.employees.list();
    return (visible ? rows.filter((e) => visible.has(e.id)) : rows).map((e) => withoutRate(e, scope.rates));
  }

  /** GET /api/employees/:id — ParseUUIDPipe answers 400 for a malformed id before we hit the database. */
  @Get(':id')
  async get(@User() user: CurrentUser, @Param('id', ParseUUIDPipe) id: string): Promise<Employee> {
    const scope = await this.scopes.for(user);
    const visible = await this.scopes.visibleEmployeeIds(scope);
    if (visible && !visible.has(id)) throw new NotFoundException('Employee not found');
    return withoutRate(await this.employees.get(id), scope.rates);
  }

  /** POST /api/employees */
  @Allow('employee.manage')
  @Audit('employee')
  @Post()
  create(@Body(new ZodValidationPipe(EmployeeInputSchema)) body: EmployeeInput): Promise<Employee> {
    return this.employees.create(body);
  }

  /** PUT /api/employees/:id */
  @Allow('employee.manage')
  @Audit('employee', { param: 'id' })
  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(EmployeeInputSchema)) body: EmployeeInput,
  ): Promise<Employee> {
    return this.employees.update(id, body);
  }

  /** PATCH /api/employees/:id/base-location — just the base city, e.g. confirming the one suggested from older text. */
  @Allow('employee.manage')
  @Audit('employee', { param: 'id' })
  @Patch(':id/base-location')
  setBaseLocation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(BaseLocationSchema)) body: BaseLocationInput,
  ): Promise<Employee> {
    return this.employees.setBaseLocation(id, body);
  }
}

/** The daily cost rate is blanked for roles without `rates.view`. */
function withoutRate(e: Employee, rates: boolean): Employee {
  return rates ? e : { ...e, dailyCost: 0 };
}
