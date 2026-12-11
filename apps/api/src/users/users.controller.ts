import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { Allow, User, type CurrentUser } from '../auth/current-user.js';
import { can } from '../auth/permissions.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  CreateUserSchema,
  ResetPasswordSchema,
  UpdateUserSchema,
  type CreateUserInput,
  type ResetPasswordInput,
  type UpdateUserInput,
  type UserDto,
} from './users.dto.js';
import { UsersService } from './users.service.js';
import { Audit } from '../audit/audit.js';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /**
   * GET /api/users: the whole list for those who manage people (Admin, HR,
   * Accounts see who has which role); everyone else gets only their own login.
   */
  @Get()
  async list(@User() user: CurrentUser): Promise<UserDto[]> {
    const all = await this.users.list();
    return can(user.role, 'user.manage') || can(user.role, 'employee.view') ? all : all.filter((u) => u.id === user.id);
  }

  /** POST /api/users */
  @Allow('user.manage')
  @Audit('login')
  @Post()
  create(@User() actor: CurrentUser, @Body(new ZodValidationPipe(CreateUserSchema)) body: CreateUserInput): Promise<UserDto> {
    return this.users.create(actor, body);
  }

  /** PUT /api/users/:id → change role or switch the login on/off */
  @Allow('user.manage')
  @Audit('login', { param: 'id' })
  @Put(':id')
  update(@User() actor: CurrentUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(UpdateUserSchema)) body: UpdateUserInput): Promise<UserDto> {
    return this.users.update(actor, id, body);
  }

  /** POST /api/users/:id/reset-password */
  @Allow('user.manage')
  @Audit('login', { param: 'id', summary: 'Reset the password' })
  @Post(':id/reset-password')
  resetPassword(
    @User() actor: CurrentUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ResetPasswordSchema)) body: ResetPasswordInput,
  ): Promise<UserDto> {
    return this.users.resetPassword(actor, id, body);
  }
}
