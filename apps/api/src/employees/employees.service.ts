import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { isUniqueViolation } from '../common/pg-errors.js';
import { DB, type Database } from '../db/db.module.js';
import { employees, type Employee } from '../db/schema.js';
import type { BaseLocationInput, EmployeeInput } from './employees.dto.js';
import { findCountry, findState } from '../projects/places.js';

@Injectable()
export class EmployeesService {
  constructor(@Inject(DB) private readonly db: Database) {}

  list(): Promise<Employee[]> {
    return this.db.select().from(employees).orderBy(asc(employees.code));
  }

  async get(id: string): Promise<Employee> {
    const [row] = await this.db.select().from(employees).where(eq(employees.id, id));
    if (!row) throw new NotFoundException('Employee not found');
    return row;
  }

  async create(input: EmployeeInput): Promise<Employee> {
    const code = input.code ?? (await this.nextCode());
    await this.assertCodeFree(code);
    const base = await this.base(input);
    try {
      const [row] = await this.db.insert(employees).values({ ...input, ...base, code }).returning();
      return row;
    } catch (err) {
      throw this.friendly(err);
    }
  }

  async update(id: string, input: EmployeeInput): Promise<Employee> {
    if (input.code) await this.assertCodeFree(input.code, id);
    const base = await this.base(input);
    try {
      const [row] = await this.db
        .update(employees)
        // Keep the current code when the form leaves it out.
        .set({ ...input, ...base, code: input.code ?? undefined })
        .where(eq(employees.id, id))
        .returning();
      if (!row) throw new NotFoundException('Employee not found');
      return row;
    } catch (err) {
      throw this.friendly(err);
    }
  }

  /** Sets just the base location, e.g. when someone confirms the city suggested from an older free-text one. */
  async setBaseLocation(id: string, input: BaseLocationInput): Promise<Employee> {
    const base = await this.base(input);
    const [row] = await this.db.update(employees).set(base).where(eq(employees.id, id)).returning();
    if (!row) throw new NotFoundException('Employee not found');
    return row;
  }

  /**
   * Checks the picked base location and spells the city the one agreed way, so DA never depends on a typo:
   * a listed city (or another name for it, e.g. "bombay") becomes its listed name, and a town added from the dropdown
   * reuses the spelling of the same town already saved for someone else in that state. With no city picked, an older
   * employee keeps their free-text base location as it was.
   */
  private async base(input: Partial<Pick<EmployeeInput, 'baseCountry' | 'baseState' | 'baseCity' | 'baseLocation'>>) {
    if (!input.baseCity) return { baseCountry: null, baseState: null, baseCity: null, baseLocation: input.baseLocation ?? '' };
    const country = findCountry(input.baseCountry);
    if (!country) throw new BadRequestException('Pick a country from the list');
    const state = findState(country.name, input.baseState);
    if (!state) throw new BadRequestException('Pick a state from the list');
    const typed = input.baseCity.trim().replace(/\s+/g, ' ');
    const key = typed.toLowerCase();
    const listed = state.cities.find((c) => c.name.toLowerCase() === key || c.aliases?.some((a) => a.toLowerCase() === key));
    let city = listed?.name;
    if (!city) {
      const [saved] = await this.db
        .select({ city: employees.baseCity })
        .from(employees)
        .where(and(eq(employees.baseCountry, country.name), eq(employees.baseState, state.name), sql`lower(${employees.baseCity}) = ${key}`))
        .limit(1);
      city = saved?.city ?? typed;
    }
    return { baseCountry: country.name, baseState: state.name, baseCity: city, baseLocation: city };
  }

  /** Employee IDs are unique regardless of case, so EMP-004 and emp-004 count as the same. */
  private async assertCodeFree(code: string, exceptId?: string): Promise<void> {
    const same = sql`lower(${employees.code}) = lower(${code})`;
    const [taken] = await this.db
      .select({ code: employees.code, name: employees.name })
      .from(employees)
      .where(exceptId ? and(same, ne(employees.id, exceptId)) : same)
      .limit(1);
    if (taken) throw new ConflictException(`Employee ID ${taken.code} is already used by ${taken.name}`);
  }

  /** EMP-001, EMP-002, … one more than the highest number in use. The web form prefills the same. */
  private async nextCode(): Promise<string> {
    const rows = await this.db.select({ code: employees.code }).from(employees);
    const max = Math.max(0, ...rows.map((r) => Number(r.code.split('-').pop()) || 0));
    return `EMP-${String(max + 1).padStart(3, '0')}`;
  }

  private friendly(err: unknown) {
    if (isUniqueViolation(err)) return new ConflictException('An employee with this email or employee ID already exists');
    return err;
  }
}
