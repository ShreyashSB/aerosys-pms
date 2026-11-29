import { useEffect } from "react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { useForm, type Errors } from "@/hooks/useForm";
import { useCreateProject, useUpdateProject } from "@/hooks/mutations";
import { useAppData } from "@/hooks/useAppData";
import { useLookups } from "@/hooks/queries";
import { CreatableSelect } from "@/components/common/CreatableSelect";
import { useAuth } from "@/auth/AuthContext";
import { PROJECT_STATUS } from "@/components/common/StatusBadges";
import { addDays, todayISO } from "@/lib/dates";
import { formatINR, formatINRShort, formatPerMd } from "@/lib/format";
import { ppi } from "@/domain/assumptions";
import { COUNTRIES, DEFAULT_COUNTRY, findCity, findCountry, findState, suggestCity } from "@/domain/places";
import type { Department, Project, ProjectStatus } from "@/types/models";

const MANAGER_DEPARTMENTS: Department[] = ["Management", "Projects", "Engineering", "Service"];

type Values = {
  code: string;
  name: string;
  clientName: string;
  site: string;
  country: string;
  state: string;
  city: string;
  projectType: string;
  workOrderNo: string;
  workOrderDate: string;
  endClient: string;
  operationalCostPerManDay: string;
  miscPct: string;
  managerId: string;
  contractValue: string;
  estimatedCost: string;
  allottedManDays: string;
  allottedExpenses: string;
  startDate: string;
  endDate: string;
  description: string;
  status: ProjectStatus;
};

function toValues(p?: Project): Values {
  // An older project without a city gets one suggested from its site text, for the user to check before saving.
  const guess = p && !p.city ? suggestCity(p.site) : null;
  return {
    code: p?.code ?? "",
    name: p?.name ?? "",
    clientName: p?.clientName ?? "",
    site: p?.site ?? "",
    country: guess?.country ?? p?.country ?? DEFAULT_COUNTRY,
    state: guess?.state ?? p?.state ?? "",
    city: guess?.city ?? p?.city ?? "",
    projectType: p?.projectType ?? "",
    workOrderNo: p?.workOrderNo ?? "",
    workOrderDate: p?.workOrderDate ?? "",
    endClient: p?.endClient ?? "",
    operationalCostPerManDay: p ? String(p.operationalCostPerManDay) : "150",
    miscPct: p ? String(p.miscPct) : "5",
    managerId: p?.managerId ?? "",
    contractValue: p ? String(p.contractValue) : "",
    estimatedCost: p ? String(p.estimatedCost) : "",
    allottedManDays: p ? String(p.allottedManDays) : "",
    allottedExpenses: p ? String(p.allottedExpenses) : "",
    startDate: p?.startDate ?? todayISO(),
    endDate: p?.endDate ?? addDays(todayISO(), 180),
    description: p?.description ?? "",
    status: p?.status ?? "planning",
  };
}

function validate(v: Values): Errors<Values> {
  const e: Errors<Values> = {};
  if (!v.name.trim()) e.name = "Project name is required";
  else if (v.name.trim().length < 4) e.name = "Name must be at least 4 characters";
  if (!v.clientName.trim()) e.clientName = "Client is required";
  if (!v.site.trim()) e.site = "Site / location is required";
  if (!findCountry(v.country)) e.country = "Select a country";
  if (!v.state) e.state = "Select a state";
  if (!v.city) e.city = "Select the city so the project shows on the map";
  else if (!findCity(v.country, v.state, v.city)) e.city = "Select a city from the list";
  if (!v.projectType.trim()) e.projectType = "Select a project type";
  if (v.code.trim().length > 80) e.code = "Keep the project ID under 80 characters";
  if (v.operationalCostPerManDay !== "" && !(Number(v.operationalCostPerManDay) >= 0)) e.operationalCostPerManDay = "Enter a valid amount";
  if (!v.managerId) e.managerId = "Select a project manager";
  const cv = Number(v.contractValue);
  if (!v.contractValue || !(cv > 0)) e.contractValue = "Enter a contract value greater than 0";
  const ec = Number(v.estimatedCost);
  if (v.estimatedCost.trim() === "") e.estimatedCost = "Enter the budgeted total cost";
  else if (!(ec >= 0)) e.estimatedCost = "Enter a valid amount";
  else if (ec > cv * 1.5 && cv > 0) e.estimatedCost = "Estimated cost looks too high vs. contract value";
  if (!(Number(v.allottedManDays) > 0)) e.allottedManDays = "Enter allotted man-days (PPI baseline)";
  const mp = Number(v.miscPct);
  if (v.miscPct !== "" && !(mp >= 0 && mp <= 100)) e.miscPct = "Enter a % between 0 and 100";
  if (v.allottedExpenses !== "" && !(Number(v.allottedExpenses) >= 0)) e.allottedExpenses = "Enter a valid amount";
  if (!v.startDate) e.startDate = "Start date is required";
  if (!v.endDate) e.endDate = "Expected completion is required";
  else if (v.startDate && v.endDate < v.startDate) e.endDate = "Must be after start date";
  return e;
}

export function ProjectFormDialog({ open, onOpenChange, project }: { open: boolean; onOpenChange: (o: boolean) => void; project?: Project }) {
  const { employees, projects } = useAppData();
  const { user } = useAuth();
  const navigate = useNavigate();
  const create = useCreateProject();
  const update = useUpdateProject();
  const form = useForm<Values>(toValues(project), validate);
  const { values: v, errors, set } = form;

  useEffect(() => {
    if (open) form.reset(toValues(project));
  }, [open, project?.id]);

  // Anyone who can run a site: management, project, engineering and service staff plus site engineers.
  // Accounts and office Admin are left out, as are inactive employees. The current manager always stays
  // listed so editing an older project never blanks the field.
  const managers = employees.filter(
    (e) =>
      e.id === project?.managerId ||
      (e.status !== "inactive" && (MANAGER_DEPARTMENTS.includes(e.department) || e.isSiteEngineer)),
  );
  const lookups = useLookups().data;
  const clients = lookups?.clients ?? [];
  const sites = lookups?.sites ?? [];
  const types = lookups?.projectTypes ?? [];
  const nextCode = `PRJ-${new Date().getFullYear()}-${String(Math.max(0, ...projects.map((p) => Number(p.code.split("-").pop()) || 0)) + 1).padStart(3, "0")}`;
  const lockManager = user?.role === "project_manager";

  const submit = form.handleSubmit((vals) => {
    const input = {
      code: vals.code.trim() || undefined,
      name: vals.name.trim(),
      clientName: vals.clientName.trim(),
      site: vals.site.trim(),
      country: vals.country,
      state: vals.state || null,
      city: vals.city || null,
      projectType: vals.projectType.trim(),
      workOrderNo: vals.workOrderNo.trim(),
      workOrderDate: vals.workOrderDate || null,
      endClient: vals.endClient.trim(),
      operationalCostPerManDay: vals.operationalCostPerManDay ? Number(vals.operationalCostPerManDay) : 0,
      miscPct: vals.miscPct === "" ? 0 : Number(vals.miscPct),
      managerId: vals.managerId,
      contractValue: Number(vals.contractValue),
      estimatedCost: Number(vals.estimatedCost),
      allottedManDays: Number(vals.allottedManDays),
      allottedExpenses: vals.allottedExpenses ? Number(vals.allottedExpenses) : 0,
      startDate: vals.startDate,
      endDate: vals.endDate,
      description: vals.description.trim(),
      status: vals.status,
    };
    if (project) {
      update.mutate(
        { id: project.id, input },
        {
          onSuccess: () => {
            toast.success("Project updated", { description: input.name });
            onOpenChange(false);
            // Closing a project prompts the PM to review the team.
            if (project.status !== "completed" && input.status === "completed") navigate(`/projects/${project.id}?review=1`);
          },
        },
      );
    } else {
      create.mutate(input, {
        onSuccess: (created) => {
          toast.success("Project created", {
            description: `${created.name} is now available for assignments and expenses.`,
            action: { label: "Open", onClick: () => navigate(`/projects/${created.id}`) },
          });
          onOpenChange(false);
        },
      });
    }
  });

  const cv = Number(v.contractValue);
  const states = findCountry(v.country)?.states ?? [];
  const cities = findState(v.country, v.state)?.cities ?? [];
  const suggested = !!project && !project.city && !!v.city && v.city === suggestCity(project.site)?.city;
  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        side="right"
        className="max-w-xl"
        title={project ? "Edit project" : "Create project"}
        description={project ? project.code : "Set up a new HVAC project, client site and project manager."}
        footer={
          <>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" form="project-form" loading={pending}>
              {project ? "Save changes" : "Create project"}
            </Button>
          </>
        }
      >
        <form id="project-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label="Project name" htmlFor="p-name" required error={errors.name} className="sm:col-span-2">
            <Input id="p-name" value={v.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Phoenix Mall HVAC Retrofit" aria-invalid={!!errors.name} autoFocus />
          </Field>
          <Field label="Project ID" htmlFor="p-code" error={errors.code} hint={project ? "Any format" : `Any format · leave blank for ${nextCode}`}>
            <Input id="p-code" value={v.code} onChange={(e) => set("code", e.target.value)} placeholder={nextCode} aria-invalid={!!errors.code} />
          </Field>
          <Field label="Project type" htmlFor="p-type" required error={errors.projectType}>
            <CreatableSelect id="p-type" value={v.projectType} onChange={(x) => set("projectType", x)} options={types} placeholder="Select type…" addLabel="Add new type…" newPlaceholder="e.g. Retro-commissioning" invalid={!!errors.projectType} />
          </Field>
          <Field label="Client" htmlFor="p-client" required error={errors.clientName}>
            <CreatableSelect id="p-client" value={v.clientName} onChange={(x) => set("clientName", x)} options={clients} placeholder="Select client…" addLabel="Add new client…" newPlaceholder="Client company name" invalid={!!errors.clientName} />
          </Field>
          <Field label="Site / area" htmlFor="p-site" required error={errors.site} hint="Building, campus or area. The city is picked below.">
            <CreatableSelect id="p-site" value={v.site} onChange={(x) => set("site", x)} options={sites} placeholder="Select site…" addLabel="Add new site…" newPlaceholder="e.g. Hinjewadi Phase 2" invalid={!!errors.site} />
          </Field>
          <Field label="Country" htmlFor="p-country" required error={errors.country}>
            <Select
              id="p-country"
              value={v.country}
              onChange={(e) => {
                set("country", e.target.value);
                set("state", "");
                set("city", "");
              }}
              aria-invalid={!!errors.country}
            >
              {COUNTRIES.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="State" htmlFor="p-state" required error={errors.state}>
            <Select
              id="p-state"
              value={v.state}
              onChange={(e) => {
                set("state", e.target.value);
                set("city", "");
              }}
              aria-invalid={!!errors.state}
            >
              <option value="">Select state…</option>
              {states.map((s) => (
                <option key={s.name}>{s.name}</option>
              ))}
            </Select>
          </Field>
          <Field
            label="City"
            htmlFor="p-city"
            required
            error={errors.city}
            hint={suggested ? `Suggested from “${project?.site}”. Check it before saving.` : "Places the project on the map. Not listed? Pick the nearest city."}
          >
            <Select id="p-city" value={v.city} onChange={(e) => set("city", e.target.value)} aria-invalid={!!errors.city} disabled={!v.state}>
              <option value="">{v.state ? "Select city…" : "Select a state first"}</option>
              {cities.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Client work order no." htmlFor="p-wo" hint="As on the annexure">
            <Input id="p-wo" value={v.workOrderNo} onChange={(e) => set("workOrderNo", e.target.value)} placeholder="e.g. WO/PMD/2026/041" />
          </Field>
          <Field label="Work order date" htmlFor="p-wo-date">
            <Input id="p-wo-date" type="date" value={v.workOrderDate} onChange={(e) => set("workOrderDate", e.target.value)} />
          </Field>
          <Field label="End client" htmlFor="p-end-client" hint="Who the work is finally for, if not the client">
            <Input id="p-end-client" value={v.endClient} onChange={(e) => set("endClient", e.target.value)} placeholder="e.g. Tata Projects" />
          </Field>
          <Field label="Project manager" htmlFor="p-mgr" required error={errors.managerId} hint={lockManager ? "Only management can reassign the project manager" : undefined}>
            <Select id="p-mgr" value={v.managerId} onChange={(e) => set("managerId", e.target.value)} aria-invalid={!!errors.managerId} disabled={lockManager}>
              <option value="">Select manager…</option>
              {managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} — {m.designation}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status" htmlFor="p-status">
            <Select id="p-status" value={v.status} onChange={(e) => set("status", e.target.value as ProjectStatus)}>
              {(Object.keys(PROJECT_STATUS) as ProjectStatus[]).map((s) => (
                <option key={s} value={s}>
                  {PROJECT_STATUS[s].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Work order value (₹)" htmlFor="p-cv" required error={errors.contractValue} hint={cv > 0 ? formatINRShort(cv) : undefined}>
            <Input id="p-cv" type="number" min={0} step={1000} value={v.contractValue} onChange={(e) => set("contractValue", e.target.value)} placeholder="e.g. 5000000" aria-invalid={!!errors.contractValue} />
          </Field>
          <Field
            label="Budgeted total cost (₹)"
            htmlFor="p-ec"
            required
            error={errors.estimatedCost}
            hint={v.estimatedCost ? formatINRShort(Number(v.estimatedCost)) : "All cost heads, as in the estimate"}
          >
            <Input id="p-ec" type="number" min={0} step={1000} value={v.estimatedCost} onChange={(e) => set("estimatedCost", e.target.value)} placeholder="e.g. 3900000" aria-invalid={!!errors.estimatedCost} />
          </Field>
          <Field
            label="Allotted man-days"
            htmlFor="p-md"
            required
            error={errors.allottedManDays}
            hint={cv > 0 && Number(v.allottedManDays) > 0 ? `PPI baseline = ${formatPerMd(ppi(cv, Number(v.allottedManDays)))}` : "Used as the PPI baseline"}
          >
            <Input id="p-md" type="number" min={0} step={5} value={v.allottedManDays} onChange={(e) => set("allottedManDays", e.target.value)} placeholder="e.g. 250" aria-invalid={!!errors.allottedManDays} />
          </Field>
          <Field label="Allotted expenses (₹)" htmlFor="p-ax" error={errors.allottedExpenses} hint={v.allottedExpenses ? formatINRShort(Number(v.allottedExpenses)) : "Site expense budget"}>
            <Input id="p-ax" type="number" min={0} step={1000} value={v.allottedExpenses} onChange={(e) => set("allottedExpenses", e.target.value)} aria-invalid={!!errors.allottedExpenses} />
          </Field>
          <Field
            label="Operational cost per man-day (₹)"
            htmlFor="p-op"
            error={errors.operationalCostPerManDay}
            hint={`Charged for each man-day logged on the project${Number(v.operationalCostPerManDay) > 0 ? ` · ${formatINR(Number(v.operationalCostPerManDay))} / man-day` : ""}`}
          >
            <Input id="p-op" type="number" min={0} step={10} value={v.operationalCostPerManDay} onChange={(e) => set("operationalCostPerManDay", e.target.value)} aria-invalid={!!errors.operationalCostPerManDay} />
          </Field>
          <Field
            label="Miscellaneous (% of work order)"
            htmlFor="p-misc"
            error={errors.miscPct}
            hint={cv > 0 && Number(v.miscPct) > 0 ? `${formatINR(Math.round((cv * Number(v.miscPct)) / 100))} over the project, charged as work progresses` : "5% unless changed"}
          >
            <Input id="p-misc" type="number" min={0} max={100} step={0.5} value={v.miscPct} onChange={(e) => set("miscPct", e.target.value)} aria-invalid={!!errors.miscPct} />
          </Field>
          <Field label="Start date" htmlFor="p-start" required error={errors.startDate}>
            <Input id="p-start" type="date" value={v.startDate} onChange={(e) => set("startDate", e.target.value)} aria-invalid={!!errors.startDate} />
          </Field>
          <Field label="Expected completion" htmlFor="p-end" required error={errors.endDate}>
            <Input id="p-end" type="date" value={v.endDate} onChange={(e) => set("endDate", e.target.value)} aria-invalid={!!errors.endDate} />
          </Field>
          <Field label="Description / scope" htmlFor="p-desc" className="sm:col-span-2">
            <Textarea id="p-desc" rows={4} value={v.description} onChange={(e) => set("description", e.target.value)} placeholder="Scope of work, key equipment, special requirements…" />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}
