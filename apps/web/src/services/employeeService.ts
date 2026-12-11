import { ApiError, clone, db, simulateLatency } from "@/api/mockDb";
import { uid } from "@/lib/utils";
import type { Employee, Role, User } from "@/types/models";
import { findCountry, findState } from "@/domain/places";
import { canonicalCity } from "@/domain/baseLocation";

/**
 * `password`: on the live database, the starting password for a new login, or
 * a new one to reset it to. The demo data has no passwords and ignores it.
 */
/** `appRole` left out (undefined) means "leave the login as it is": what HR sends, since only Admin manages logins. */
export type EmployeeInput = Omit<Employee, "id" | "code"> & { code?: string; appRole?: Role | null; password?: string };

function validate(input: EmployeeInput) {
  if (!input.name.trim()) throw new ApiError("Name is required");
  if (!/^\S+@\S+\.\S+$/.test(input.email)) throw new ApiError("A valid email is required");
  if (!(input.dailyCost >= 0)) throw new ApiError("Daily cost cannot be negative");
}

function assertCodeFree(employees: Employee[], code: string | undefined, exceptId?: string) {
  const c = code?.trim().toLowerCase();
  const taken = c && employees.find((e) => e.id !== exceptId && e.code.toLowerCase() === c);
  if (taken) throw new ApiError(`Employee ID ${taken.code} is already used by ${taken.name}`, 409);
}

export type BaseLocation = { baseCountry: string; baseState: string; baseCity: string };

/** Same rules as the API: a known country and state, and the city spelled the one agreed way. */
function withBase(employees: Employee[], input: { baseCountry?: string | null; baseState?: string | null; baseCity?: string | null; baseLocation?: string }, exceptId?: string) {
  if (!input.baseCity?.trim()) return { baseCountry: null, baseState: null, baseCity: null, baseLocation: input.baseLocation ?? "" };
  if (!findCountry(input.baseCountry)) throw new ApiError("Pick a country from the list");
  if (!findState(input.baseCountry, input.baseState)) throw new ApiError("Pick a state from the list");
  const city = canonicalCity(input.baseCountry!, input.baseState!, input.baseCity, employees.filter((e) => e.id !== exceptId));
  return { baseCountry: input.baseCountry!, baseState: input.baseState!, baseCity: city, baseLocation: city };
}

function syncUser(users: User[], emp: Employee, role: Role | null | undefined) {
  if (role === undefined) return;
  const existing = users.find((u) => u.employeeId === emp.id);
  if (!role) {
    if (existing) users.splice(users.indexOf(existing), 1);
    return;
  }
  if (existing) {
    existing.role = role;
    existing.email = emp.email;
  } else users.push({ id: uid("usr"), employeeId: emp.id, role, email: emp.email });
}

export const employeeService = {
  // GET /api/employees
  async list(): Promise<Employee[]> {
    await simulateLatency();
    return clone(db.read().employees);
  },

  // GET /api/users
  async listUsers(): Promise<User[]> {
    await simulateLatency(50, 120);
    return clone(db.read().users);
  },

  async create(input: EmployeeInput): Promise<Employee> {
    await simulateLatency();
    validate(input);
    return db.write((data) => {
      if (data.employees.some((e) => e.email.toLowerCase() === input.email.toLowerCase()))
        throw new ApiError("An employee with this email already exists");
      assertCodeFree(data.employees, input.code);
      const { appRole, code, password: _password, ...rest } = input;
      const nextNo = Math.max(100, ...data.employees.map((e) => Number(e.code.split("-")[1]) || 0)) + 1;
      const emp: Employee = { ...rest, ...withBase(data.employees, rest), id: uid("emp"), code: code?.trim() || `AHV-${nextNo}` };
      data.employees.push(emp);
      syncUser(data.users, emp, appRole);
      return clone(emp);
    });
  },

  async update(id: string, input: EmployeeInput): Promise<Employee> {
    await simulateLatency();
    validate(input);
    return db.write((data) => {
      const emp = data.employees.find((e) => e.id === id);
      if (!emp) throw new ApiError("Employee not found", 404);
      assertCodeFree(data.employees, input.code, id);
      const { appRole, code, password: _password, ...rest } = input;
      Object.assign(emp, rest, withBase(data.employees, rest, id));
      if (code?.trim()) emp.code = code.trim();
      syncUser(data.users, emp, appRole);
      return clone(emp);
    });
  },

  // PATCH /api/employees/:id/base-location – just the base city, e.g. confirming the one suggested from older text
  async setBaseLocation(id: string, base: BaseLocation): Promise<Employee> {
    await simulateLatency();
    return db.write((data) => {
      const emp = data.employees.find((e) => e.id === id);
      if (!emp) throw new ApiError("Employee not found", 404);
      if (!base.baseCity?.trim()) throw new ApiError("Pick a city");
      Object.assign(emp, withBase(data.employees, base, id));
      return clone(emp);
    });
  },
};
