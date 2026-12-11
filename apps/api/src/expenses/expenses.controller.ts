import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { can } from '../auth/permissions.js';
import { ReadScopeService } from '../auth/read-scope.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import type { Expense } from '../db/schema.js';
import { ExpenseInputSchema, ExpenseQuerySchema, type ExpenseInput, type ExpenseQuery } from './expenses.dto.js';
import { ExpensesService } from './expenses.service.js';
import { Audit } from '../audit/audit.js';

/**
 * Accounts records expenses on behalf of whoever spent the money. A recorded
 * expense counts towards project cost straight away, so there is no
 * approve/reject step.
 */
@Controller('expenses')
export class ExpensesController {
  constructor(
    private readonly expenses: ExpensesService,
    private readonly scopes: ReadScopeService,
  ) {}

  /** GET /api/expenses?projectId=… (optional) */
  @Get()
  async list(@User() user: CurrentUser, @Query(new ZodValidationPipe(ExpenseQuerySchema)) q: ExpenseQuery): Promise<Expense[]> {
    const rows = await this.expenses.list(q);
    if (can(user.role, 'expense.viewAll')) return rows;
    // Site Leads: everything spent on their sites, plus anything in their own name.
    const scope = await this.scopes.for(user);
    const mine = scope.visibleProjectIds;
    return rows.filter((e) => e.employeeId === user.employeeId || (mine !== null && mine.has(e.projectId)));
  }

  /** POST /api/expenses */
  @Allow('expense.create')
  @Audit('expense')
  @Post()
  create(@User() user: CurrentUser, @Body(new ZodValidationPipe(ExpenseInputSchema)) body: ExpenseInput): Promise<Expense> {
    return this.expenses.create(body, user);
  }

  /** DELETE /api/expenses/:id → remove a wrong entry (204) */
  @Allow('expense.create')
  @Audit('expense', { param: 'id' })
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.expenses.remove(id);
  }
}
