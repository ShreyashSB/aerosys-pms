/**
 * Future projects (status Planning) grouped by start month, 3 or 6 months ahead, with the "can we take it up"
 * check: engineers, technicians and instruments needed against those free for the project's dates (people based
 * in its city counted first), the gap, and Admin's manual budget and scope checks.
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, Check, MapPin, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/common/States";
import { useSaveProjectPlan } from "@/hooks/mutations";
import { capacityFor, futureGroups, PLAN_STAGE_LABEL, type Capacity } from "@/domain/planning";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Employee, Instrument, Leave, PlanStage, Project, ProjectAssignment, ProjectPlan, ProjectPlanInput } from "@/types/models";

const STAGE_TONE: Record<PlanStage, "neutral" | "info" | "success"> = { enquiry: "neutral", tender: "info", confirmed: "success" };

function MonthsToggle({ value, onChange }: { value: 3 | 6; onChange: (v: 3 | 6) => void }) {
  return (
    <div className="inline-flex shrink-0 rounded-full bg-muted p-0.5" role="group" aria-label="Months shown">
      {([3, 6] as const).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={value === m}
          onClick={() => onChange(m)}
          className={cn("cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors", value === m ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
        >
          {m} months
        </button>
      ))}
    </div>
  );
}

/** One "needed vs free" line: e.g. Engineers 4 needed · 2 free (1 in Pune) · short by 2. */
function NeedRow({ label, need, free, local, city }: { label: string; need: number; free: number; local?: number; city?: string | null }) {
  const gap = need - free;
  return (
    <tr className="border-t">
      <td className="py-1.5 pr-3">{label}</td>
      <td className="py-1.5 pr-3 text-right tabular">{need}</td>
      <td className="py-1.5 pr-3 text-right tabular">
        {free}
        {local !== undefined && city && local > 0 && <span className="text-xs text-muted-foreground"> ({local} in {city})</span>}
      </td>
      <td className="py-1.5 text-right">
        {need === 0 ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : gap > 0 ? (
          <Badge tone="danger">Short by {gap}</Badge>
        ) : (
          <Badge tone="success">Enough</Badge>
        )}
      </td>
    </tr>
  );
}

function Verdict({ plan, cap }: { plan?: ProjectPlan; cap: Capacity }) {
  if (!plan) return <Badge tone="outline">Needs not entered</Badge>;
  const short =
    Math.max(0, plan.needEngineers - cap.freeEngineers.length) + Math.max(0, plan.needTechnicians - cap.freeTechnicians.length) + Math.max(0, plan.needInstruments - cap.freeInstruments);
  if (short > 0) return <Badge tone="danger">Can't take up as planned</Badge>;
  if (!plan.budgetChecked || !plan.scopeChecked) return <Badge tone="warning">People free, checks pending</Badge>;
  return <Badge tone="success">Can take it up</Badge>;
}

function Check_({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", ok ? "text-success" : "text-muted-foreground")}>
      {ok ? <Check className="size-3.5" /> : <X className="size-3.5" />} {label}
    </span>
  );
}

function FutureCard({ project, plan, cap, manager, canManage, onEdit }: { project: Project; plan?: ProjectPlan; cap: Capacity; manager: string; canManage: boolean; onEdit: () => void }) {
  const local = (list: Employee[]) => list.filter((e) => project.city && e.baseCity === project.city).length;
  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link to={`/projects/${project.id}`} className="text-sm font-medium hover:underline">{project.name}</Link>
          <p className="text-xs text-muted-foreground">
            {project.code} · {project.clientName}
            {manager ? ` · ${manager}` : ""}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3" /> {project.city ?? project.site} · {formatDate(project.startDate)} – {formatDate(project.endDate)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {plan && <Badge tone={STAGE_TONE[plan.stage]}>{PLAN_STAGE_LABEL[plan.stage]}</Badge>}
          <Verdict plan={plan} cap={cap} />
          {canManage && (
            <Button variant="ghost" size="icon-sm" aria-label={`Edit planning details of ${project.name}`} onClick={onEdit}>
              <Pencil />
            </Button>
          )}
        </div>
      </div>
      {plan?.comment && <p className="rounded-md bg-muted/60 px-3 py-2 text-sm">{plan.comment}</p>}
      {plan ? (
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <table className="w-full max-w-xl text-sm">
            <caption className="sr-only">Needed against free for {project.name}</caption>
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="pb-1 text-left font-medium" />
                <th className="pb-1 pr-3 text-right font-medium">Needed</th>
                <th className="pb-1 pr-3 text-right font-medium">Free</th>
                <th className="pb-1 text-right font-medium">Gap</th>
              </tr>
            </thead>
            <tbody>
              <NeedRow label="Engineers" need={plan.needEngineers} free={cap.freeEngineers.length} local={local(cap.freeEngineers)} city={project.city} />
              <NeedRow label="Technicians" need={plan.needTechnicians} free={cap.freeTechnicians.length} local={local(cap.freeTechnicians)} city={project.city} />
              <NeedRow label="Instruments" need={plan.needInstruments} free={cap.freeInstruments} />
            </tbody>
          </table>
          <div className="flex gap-4 md:flex-col md:gap-1">
            <Check_ ok={plan.budgetChecked} label="Budget checked" />
            <Check_ ok={plan.scopeChecked} label="Scope of work checked" />
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {canManage ? "Add the stage, a comment and what it needs to check whether it can be taken up." : "Planning details not entered yet."}
        </p>
      )}
    </li>
  );
}

export function FutureProjects({
  projects,
  plans,
  employees,
  employeeById,
  assignments,
  projectById,
  leaves,
  instruments,
  today,
  months,
  onMonthsChange,
  canManage,
  actorId,
  loading,
}: {
  projects: Project[];
  plans: ProjectPlan[];
  employees: Employee[];
  employeeById: Map<string, Employee>;
  assignments: ProjectAssignment[];
  projectById: Map<string, Project>;
  leaves: Leave[];
  instruments: Instrument[];
  today: string;
  months: 3 | 6;
  onMonthsChange: (m: 3 | 6) => void;
  canManage: boolean;
  actorId: string;
  loading: boolean;
}) {
  const [editing, setEditing] = useState<Project | null>(null);
  const groups = useMemo(() => futureGroups(projects, today, months), [projects, today, months]);
  const planBy = useMemo(() => new Map(plans.map((p) => [p.projectId, p])), [plans]);
  const total = groups.reduce((s, g) => s + g.projects.length, 0);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>Future projects</CardTitle>
          <CardDescription>Projects with status Planning, by start month. Free means on no project team during the project's dates.</CardDescription>
        </div>
        <MonthsToggle value={months} onChange={onMonthsChange} />
      </CardHeader>
      <CardContent className="px-0 pb-0">
        {loading ? (
          <div className="space-y-2 px-5 pb-5">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : total === 0 ? (
          <EmptyState icon={<CalendarPlus />} title={`No projects planned to start in the next ${months} months`} description="Add a project with status Planning on the Projects page and it shows here." />
        ) : (
          groups.map((g) => (
            <section key={g.key} aria-label={g.label}>
              <p className={cn("border-t bg-muted/40 px-5 py-2 text-xs font-medium", g.key === "late" ? "text-danger" : "text-muted-foreground")}>
                {g.label} · {g.projects.length} project{g.projects.length === 1 ? "" : "s"}
              </p>
              {g.projects.length > 0 && (
                <ul className="divide-y border-t">
                  {g.projects.map((p) => (
                    <FutureCard
                      key={p.id}
                      project={p}
                      plan={planBy.get(p.id)}
                      cap={capacityFor(p, employees, assignments, projectById, leaves, instruments)}
                      manager={employeeById.get(p.managerId)?.name ?? ""}
                      canManage={canManage}
                      onEdit={() => setEditing(p)}
                    />
                  ))}
                </ul>
              )}
            </section>
          ))
        )}
      </CardContent>
      {canManage && <PlanDialog project={editing} plan={editing ? planBy.get(editing.id) : undefined} onClose={() => setEditing(null)} actorId={actorId} />}
    </Card>
  );
}

const EMPTY: ProjectPlanInput = { stage: "enquiry", comment: "", needEngineers: 0, needTechnicians: 0, needInstruments: 0, budgetChecked: false, scopeChecked: false };

function PlanDialog({ project, plan, onClose, actorId }: { project: Project | null; plan?: ProjectPlan; onClose: () => void; actorId: string }) {
  const save = useSaveProjectPlan();
  const [v, setV] = useState<ProjectPlanInput>(EMPTY);
  useEffect(() => {
    if (project) setV(plan ? { ...EMPTY, ...plan } : EMPTY);
  }, [project?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof ProjectPlanInput>(k: K, val: ProjectPlanInput[K]) => setV((x) => ({ ...x, [k]: val }));
  const num = (s: string) => Math.max(0, Math.min(999, Math.floor(Number(s) || 0)));
  const submit = () => {
    if (!project) return;
    save.mutate({ projectId: project.id, input: { ...v, comment: v.comment.trim() }, actorId }, { onSuccess: () => (toast.success("Planning details saved", { description: project.name }), onClose()) });
  };
  return (
    <Dialog open={!!project} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Planning details"
        description={project?.name}
        footer={
          <>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={submit} loading={save.isPending}>Save</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Stage" htmlFor="pl-stage" className="sm:col-span-3">
            <Select id="pl-stage" value={v.stage} onChange={(e) => set("stage", e.target.value as PlanStage)}>
              {(Object.keys(PLAN_STAGE_LABEL) as PlanStage[]).map((s) => (
                <option key={s} value={s}>{PLAN_STAGE_LABEL[s]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Engineers needed" htmlFor="pl-eng">
            <Input id="pl-eng" type="number" min={0} value={v.needEngineers} onChange={(e) => set("needEngineers", num(e.target.value))} />
          </Field>
          <Field label="Technicians needed" htmlFor="pl-tech">
            <Input id="pl-tech" type="number" min={0} value={v.needTechnicians} onChange={(e) => set("needTechnicians", num(e.target.value))} />
          </Field>
          <Field label="Instruments needed" htmlFor="pl-ins">
            <Input id="pl-ins" type="number" min={0} value={v.needInstruments} onChange={(e) => set("needInstruments", num(e.target.value))} />
          </Field>
          <div className="flex flex-col gap-2 sm:col-span-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={v.budgetChecked} onChange={(e) => set("budgetChecked", e.target.checked)} />
              Budget checked and workable
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={v.scopeChecked} onChange={(e) => set("scopeChecked", e.target.checked)} />
              Scope of work checked and workable
            </label>
          </div>
          <Field label="Comment" htmlFor="pl-comment" className="sm:col-span-3" hint="e.g. PO expected next week, needs a cleanroom specialist">
            <Textarea id="pl-comment" rows={3} maxLength={1000} value={v.comment} onChange={(e) => set("comment", e.target.value)} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}
