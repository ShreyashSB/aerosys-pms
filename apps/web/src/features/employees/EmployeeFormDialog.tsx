import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { useForm, type Errors } from "@/hooks/useForm";
import { useCreateEmployee, useUpdateEmployee } from "@/hooks/mutations";
import { useEmployees } from "@/hooks/queries";
import { useAuth } from "@/auth/AuthContext";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/auth/permissions";
import { EMPLOYEE_STATUS } from "@/components/common/StatusBadges";
import { todayISO } from "@/lib/dates";
import { formatINR } from "@/lib/format";
import { USE_API } from "@/api/http";
import { MIN_PASSWORD } from "@/features/auth/ChangePasswordForm";
import { CreatableSelect } from "@/components/common/CreatableSelect";
import { COUNTRIES, DEFAULT_COUNTRY, findCountry, findState } from "@/domain/places";
import { addedCities, baseSuggestion, canonicalCity } from "@/domain/baseLocation";
import type { Department, Employee, EmployeeStatus, Role, WorkType } from "@/types/models";

const DEPARTMENTS: Department[] = ["Management", "Projects", "Engineering", "Service", "Accounts", "Admin"];

/**
 * What a new person in each department usually needs. Picking the department
 * fills in app access and site work with these; both can still be changed.
 */
const DEPARTMENT_DEFAULTS: Record<Department, { appRole: Role | ""; isSiteEngineer: boolean; workType: WorkType | "" }> = {
  Management: { appRole: "management", isSiteEngineer: false, workType: "" },
  Projects: { appRole: "project_manager", isSiteEngineer: false, workType: "" },
  Engineering: { appRole: "site_engineer", isSiteEngineer: true, workType: "engineer" },
  Service: { appRole: "", isSiteEngineer: true, workType: "technician" },
  Accounts: { appRole: "accounts", isSiteEngineer: false, workType: "" },
  Admin: { appRole: "hr", isSiteEngineer: false, workType: "" },
};

function Section({ title, children, className = "sm:grid-cols-2" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <fieldset className={`col-span-full grid grid-cols-1 gap-4 ${className}`}>
      <legend className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</legend>
      {children}
    </fieldset>
  );
}

type Values = {
  code: string;
  name: string;
  email: string;
  phone: string;
  department: Department;
  designation: string;
  dailyCost: string;
  joiningDate: string;
  status: EmployeeStatus;
  isSiteEngineer: boolean;
  /** Engineer or technician; "" for office staff. */
  workType: WorkType | "";
  baseCountry: string;
  baseState: string;
  baseCity: string;
  appRole: Role | "";
  /** Live database only: starting password for a new login, or a new one to reset it to. */
  password: string;
};

/**
 * The ID a new employee gets unless someone types another: EMP- and one more than
 * the highest number after the last dash in use. Same rule as the server's when no ID is sent.
 */
export function nextEmployeeCode(list: Pick<Employee, "code">[]): string {
  const max = Math.max(0, ...list.map((e) => Number(e.code.split("-").pop()) || 0));
  return `EMP-${String(max + 1).padStart(3, "0")}`;
}

/** `hasLogin`: the employee already has an active login (so the password field is optional). */
const validate = (v: Values, hasLogin: boolean, others: Employee[]): Errors<Values> => {
  const e: Errors<Values> = {};
  const code = v.code.trim();
  if (!code) e.code = "Employee ID is required";
  else if (code.length > 20) e.code = "At most 20 characters";
  else {
    const taken = others.find((o) => o.code.toLowerCase() === code.toLowerCase());
    if (taken) e.code = `Already used by ${taken.name}`;
  }
  if (USE_API && v.appRole) {
    if (!hasLogin && !v.password) e.password = "Set a starting password for the new login";
    else if (v.password && v.password.length < MIN_PASSWORD) e.password = `At least ${MIN_PASSWORD} characters`;
  }
  if (!v.name.trim()) e.name = "Name is required";
  if (!/^\S+@\S+\.\S+$/.test(v.email)) e.email = "Enter a valid email";
  if (!v.designation.trim()) e.designation = "Designation is required";
  if (v.dailyCost === "" || !(Number(v.dailyCost) >= 0)) e.dailyCost = "Enter the daily cost rate";
  if (!v.joiningDate) e.joiningDate = "Joining date is required";
  if (!findCountry(v.baseCountry)) e.baseCountry = "Select a country";
  if (!v.baseState) e.baseState = "Select a state";
  if (!v.baseCity.trim()) e.baseCity = "Select the city they're based in, so DA is worked out right";
  return e;
};

export function EmployeeFormDialog({
  open,
  onOpenChange,
  employee,
  defaults,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  employee?: Employee;
  defaults?: Partial<Values>;
}) {
  const { users, can: canDo } = useAuth();
  // Only Admin gives or changes logins; HR edits everything else about a person.
  const canLogins = canDo("user.manage");
  const { data: allEmployees } = useEmployees();
  const create = useCreateEmployee();
  const update = useUpdateEmployee();
  const toValues = (e?: Employee): Values => {
    // An older employee has only free text ("Pune HO"); suggest the city it names, for someone to check.
    const guess = e ? baseSuggestion(e) : null;
    return {
    code: e?.code ?? nextEmployeeCode(allEmployees ?? []),
    name: e?.name ?? "",
    email: e?.email ?? "",
    phone: e?.phone ?? "",
    department: e?.department ?? "Engineering",
    designation: e?.designation ?? "",
    dailyCost: e ? String(e.dailyCost) : "",
    joiningDate: e?.joiningDate ?? todayISO(),
    status: e?.status ?? "active",
    isSiteEngineer: e?.isSiteEngineer ?? DEPARTMENT_DEFAULTS.Engineering.isSiteEngineer,
    workType: e ? (e.workType ?? "") : DEPARTMENT_DEFAULTS.Engineering.workType,
    baseCountry: e?.baseCountry ?? guess?.country ?? DEFAULT_COUNTRY,
    baseState: e?.baseState ?? guess?.state ?? (e ? "" : "Maharashtra"),
    baseCity: e?.baseCity ?? guess?.city ?? (e ? "" : "Pune"),
    appRole: e ? (users.find((u) => u.employeeId === e.id)?.role ?? "") : canLogins ? DEPARTMENT_DEFAULTS.Engineering.appRole : "",
    password: "",
    ...(!e ? defaults : {}),
    };
  };
  const hasLogin = !!employee && users.some((u) => u.employeeId === employee.id);
  const others = useMemo(() => (allEmployees ?? []).filter((o) => o.id !== employee?.id), [allEmployees, employee?.id]);
  const form = useForm<Values>(toValues(employee), useCallback((v: Values) => validate(v, hasLogin, others), [hasLogin, others]));
  const { values: v, errors, set } = form;

  // Once someone picks access or site work by hand, a later department change leaves them alone.
  const chosen = useRef({ appRole: false, isSiteEngineer: false, workType: false });
  useEffect(() => {
    if (open) {
      form.reset(toValues(employee));
      chosen.current = { appRole: !!employee || !canLogins, isSiteEngineer: !!employee, workType: !!employee };
    }
  }, [open, employee?.id]);

  // Opened before the employee list arrived: fill in the next ID once it does.
  useEffect(() => {
    if (open && !employee && allEmployees && !v.code) set("code", nextEmployeeCode(allEmployees));
  }, [open, employee, allEmployees]);

  const setDepartment = (d: Department) => {
    set("department", d);
    if (!chosen.current.appRole) set("appRole", DEPARTMENT_DEFAULTS[d].appRole);
    if (!chosen.current.isSiteEngineer) set("isSiteEngineer", DEPARTMENT_DEFAULTS[d].isSiteEngineer);
    if (!chosen.current.workType) set("workType", DEPARTMENT_DEFAULTS[d].workType);
  };

  const submit = form.handleSubmit((vals) => {
    const input = {
      ...vals,
      code: vals.code.trim(),
      name: vals.name.trim(),
      designation: vals.designation.trim(),
      workType: vals.workType || null,
      dailyCost: Number(vals.dailyCost),
      // Left out entirely without user.manage, so saving never touches the login.
      appRole: canLogins ? vals.appRole || null : undefined,
      password: canLogins ? vals.password || undefined : undefined,
      baseCity: canonicalCity(vals.baseCountry, vals.baseState, vals.baseCity, others),
      baseLocation: canonicalCity(vals.baseCountry, vals.baseState, vals.baseCity, others),
    };
    const done = (msg: string) => () => {
      toast.success(msg, { description: input.name });
      onOpenChange(false);
    };
    if (employee) update.mutate({ id: employee.id, input }, { onSuccess: done("Employee updated") });
    else create.mutate(input, { onSuccess: done("Employee added") });
  });

  const pending = create.isPending || update.isPending;
  const guess = employee ? baseSuggestion(employee) : null;
  const baseHint =
    employee && !employee.baseCity && employee.baseLocation && v.baseCity === guess?.city
      ? `Suggested from “${employee.baseLocation}”. Check it before saving.`
      : employee && !employee.baseCity && employee.baseLocation && !guess
        ? `Was typed as “${employee.baseLocation}”. Pick the city it means.`
        : v.baseCity
          ? `DA is paid for each day they work on a project outside ${v.baseCity}.`
          : "DA is paid for each day they work on a project outside this city.";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        side="right"
        title={employee ? "Edit employee" : defaults?.isSiteEngineer ? "Add site engineer" : "Add employee"}
        description={employee?.code}
        footer={
          <>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" form="employee-form" loading={pending}>
              {employee ? "Save changes" : "Add employee"}
            </Button>
          </>
        }
      >
        <form id="employee-form" onSubmit={submit} className="grid grid-cols-1 gap-6" noValidate>
          <Section title="Person">
            <Field label="Full name" htmlFor="e-name" required error={errors.name}>
              <Input id="e-name" value={v.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} autoFocus />
            </Field>
            <Field label="Email" htmlFor="e-email" required error={errors.email} hint={v.appRole ? "They sign in with this" : undefined}>
              <Input id="e-email" type="email" value={v.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!errors.email} />
            </Field>
            <Field label="Phone" htmlFor="e-phone">
              <Input id="e-phone" value={v.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+91" />
            </Field>
          </Section>

          <Section title="Base location" className="sm:grid-cols-3">
            <Field label="Country" htmlFor="e-country" required error={errors.baseCountry}>
              <Select
                id="e-country"
                value={v.baseCountry}
                onChange={(e) => {
                  set("baseCountry", e.target.value);
                  set("baseState", "");
                  set("baseCity", "");
                }}
                aria-invalid={!!errors.baseCountry}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.name}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="State" htmlFor="e-state" required error={errors.baseState}>
              <Select
                id="e-state"
                value={v.baseState}
                onChange={(e) => {
                  set("baseState", e.target.value);
                  set("baseCity", "");
                }}
                aria-invalid={!!errors.baseState}
              >
                <option value="">Select state…</option>
                {(findCountry(v.baseCountry)?.states ?? []).map((s) => (
                  <option key={s.name}>{s.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="City" htmlFor="e-city" required error={errors.baseCity}>
              {v.baseState ? (
                <CreatableSelect
                  id="e-city"
                  value={v.baseCity}
                  onChange={(x) => set("baseCity", canonicalCity(v.baseCountry, v.baseState, x, others))}
                  options={[
                    ...(findState(v.baseCountry, v.baseState)?.cities.map((c) => c.name) ?? []),
                    ...addedCities(others, v.baseCountry, v.baseState),
                  ].sort((a, b) => a.localeCompare(b))}
                  placeholder="Select city…"
                  addLabel="Add a town not in the list…"
                  newPlaceholder="Town name, e.g. Talegaon"
                  invalid={!!errors.baseCity}
                />
              ) : (
                <Select id="e-city" disabled value="">
                  <option value="">Select a state first</option>
                </Select>
              )}
            </Field>
            <p className="col-span-full -mt-2 text-xs text-muted-foreground">{baseHint}</p>
          </Section>

          <Section title="Job">
            <Field label="Department" htmlFor="e-dept" hint={employee ? undefined : canLogins ? "Fills in app access below" : undefined}>
              <Select id="e-dept" value={v.department} onChange={(e) => setDepartment(e.target.value as Department)}>
                {DEPARTMENTS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </Select>
            </Field>
            <Field label="Designation" htmlFor="e-desig" required error={errors.designation}>
              <Input id="e-desig" value={v.designation} onChange={(e) => set("designation", e.target.value)} placeholder="e.g. Site Engineer" aria-invalid={!!errors.designation} />
            </Field>
            <Field label="Engineer or technician" htmlFor="e-worktype" hint="Splits the team on the planning page. Costing is the same.">
              <Select
                id="e-worktype"
                value={v.workType}
                onChange={(e) => {
                  chosen.current.workType = true;
                  set("workType", e.target.value as WorkType | "");
                }}
              >
                <option value="engineer">Engineer</option>
                <option value="technician">Technician</option>
                <option value="">Neither (office staff)</option>
              </Select>
            </Field>
            <Field
              label="Daily cost (₹ / day)"
              htmlFor="e-sal"
              required
              error={errors.dailyCost}
              hint={`${v.dailyCost ? `${formatINR(Number(v.dailyCost))} per man-day · ` : ""}Rate charged to projects, not salary`}
            >
              <Input id="e-sal" type="number" min={0} step={50} value={v.dailyCost} onChange={(e) => set("dailyCost", e.target.value)} aria-invalid={!!errors.dailyCost} placeholder="e.g. 3500" />
            </Field>
            <Field label="Joining date" htmlFor="e-join" required error={errors.joiningDate}>
              <Input id="e-join" type="date" value={v.joiningDate} onChange={(e) => set("joiningDate", e.target.value)} />
            </Field>
            <Field label="Employee ID" htmlFor="e-code" required error={errors.code} hint={employee ? undefined : "Next free number. Change it if you use your own."}>
              <Input id="e-code" value={v.code} onChange={(e) => set("code", e.target.value)} aria-invalid={!!errors.code} maxLength={20} autoComplete="off" />
            </Field>
            <Field label="Status" htmlFor="e-status">
              <Select id="e-status" value={v.status} onChange={(e) => set("status", e.target.value as EmployeeStatus)}>
                {(Object.keys(EMPLOYEE_STATUS) as EmployeeStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {EMPLOYEE_STATUS[s].label}
                  </option>
                ))}
              </Select>
            </Field>
            <label className="col-span-full flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-primary"
                checked={v.isSiteEngineer}
                onChange={(e) => {
                  chosen.current.isSiteEngineer = true;
                  set("isSiteEngineer", e.target.checked);
                }}
              />
              <span>
                Works on project sites
                <span className="block text-xs text-muted-foreground">Can be put on a project team and marked in daily attendance.</span>
              </span>
            </label>
          </Section>

          {canLogins && <Section title="App access">
            <Field
              label="Can sign in as"
              htmlFor="e-role"
              className="col-span-full"
              hint={v.appRole ? ROLE_DESCRIPTIONS[v.appRole] : USE_API && hasLogin ? "Their login will be switched off." : "No login. They still appear in lists, teams and attendance."}
            >
              <Select
                id="e-role"
                value={v.appRole}
                onChange={(e) => {
                  chosen.current.appRole = true;
                  set("appRole", e.target.value as Role | "");
                }}
              >
                <option value="">No login</option>
                {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </Field>
            {USE_API && v.appRole && (
              <Field
                label={hasLogin ? "Reset password" : "Starting password"}
                htmlFor="e-pass"
                className="col-span-full"
                required={!hasLogin}
                error={errors.password}
                hint={hasLogin ? "Leave blank to keep their password. A new one must be changed at next sign-in." : "Share it with them; they choose their own at first sign-in."}
              >
                <Input id="e-pass" type="text" autoComplete="off" value={v.password} onChange={(e) => set("password", e.target.value)} aria-invalid={!!errors.password} />
              </Field>
            )}
          </Section>}
        </form>
      </DialogContent>
    </Dialog>
  );
}
