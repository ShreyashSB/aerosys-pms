import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import { DB, type Database } from '../db/db.module.js';
import { employees, leaves, type LeaveRow } from '../db/schema.js';
import type { LeaveDto, LeaveInput, LeaveQuery } from './leaves.dto.js';

const toDto = (r: LeaveRow): LeaveDto => ({
  id: r.id,
  employeeId: r.employeeId,
  fromDate: r.fromDate,
  toDate: r.toDate,
  note: r.note,
  recordedById: r.recordedById,
  createdAt: r.createdAt.toISOString(),
});

@Injectable()
export class LeavesService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(q: LeaveQuery): Promise<LeaveDto[]> {
    const rows = await this.db
      .select()
      .from(leaves)
      .where(and(lte(leaves.fromDate, q.to), gte(leaves.toDate, q.from)))
      .orderBy(asc(leaves.fromDate));
    return rows.map(toDto);
  }

  async create(input: LeaveInput, recordedById: string): Promise<LeaveDto> {
    const [emp] = await this.db.select({ id: employees.id }).from(employees).where(eq(employees.id, input.employeeId));
    if (!emp) throw new BadRequestException('Employee not found');
    const [row] = await this.db.insert(leaves).values({ ...input, recordedById }).returning();
    return toDto(row);
  }

  async remove(id: string): Promise<void> {
    const [row] = await this.db.delete(leaves).where(eq(leaves.id, id)).returning({ id: leaves.id });
    if (!row) throw new NotFoundException('Leave not found');
  }
}
