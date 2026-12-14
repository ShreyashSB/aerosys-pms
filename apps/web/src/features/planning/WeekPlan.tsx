/**
 * The week-wise plan: which site each engineer and technician goes to in a week, made by Admin and Lead, next to
 * where they actually were (the attendance tracker where it has marks, otherwise their project team that week).
 */
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Save } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { useSaveWeekPlan } from "@/hooks/mutations";
import { planningService } from "@/services";
import { leaveOn, projectOn, teamOn, WORK_TYPE_LABEL } from "@/domain/planning";
import { addDays } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AttendanceMark, Employee, Leave, Project, ProjectAssignment, WeekPlanEntry, WeekPlanEntryInput } from "@/types/models";

const OTHER = "__other";

interface Draft {
  site: string; // project id, OTHER, or "" for no plan
  other: string;
}

/** Where someone actually was that week: the site they were marked at most, else the project team they were on. */
function actualOf(e: Employee, weekStart: string, today: string, marks: AttendanceMark[], assignments: ProjectAssignment[], projects: Map<string, Project>, leaves: Leave[]) {
  if (weekStart > today) return null;
  const counts = new Map<string, number>();
  for (const m of marks) {
    if (m.employeeId !== e.id || m.status !== "present") continue;
    const key = m.projectId ?? `other:${m.otherSite}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  if (counts.size) {
    const [key] = [...counts].sort((a, b) => b[1] - a[1])[0]!;
    return key.startsWith("other:") ? { projectId: null, label: key.slice(6) || "Other place", source: "Attendance" } : { projectId: key, label: projects.get(key)?.code ?? "Project", source: "Attendance" };
  }
  let leaveDays = 0;
  for (let i = 0; i < 5; i++) {
    const d = addDays(weekStart, i);
    if (d > today) break;
    if (leaveOn(e.id, d, leaves) || (d === today && e.status === "on_leave")) {
      leaveDays++;
      continue;
    }
    const p = projectOn(e.id, d, assignments, projects);
    if (p) return { projectId: p.id, label: p.code, source: "Team" };
  }
  return leaveDays ? { projectId: null, label: "On leave", source: `${leaveDays} day${leaveDays === 1 ? "" : "s"}` } : { projectId: null, label: "", source: "" };
}

export function WeekPlan({
  weekStart,
  onWeekChange,
  today,
  entries,
  marks,
  employees,
  projects,
  projectById,
  assignments,
  leaves,
  canManage,
  actorId,
  loading,
}: {
  weekStart: string;
  onWeekChange: (w: string) => void;
  today: string;
  entries: WeekPlanEntry[];
  marks: AttendanceMark[];
  employees: Employee[];
  projects: Project[];
  projectById: Map<string, Project>;
  assignments: ProjectAssignment[];
  leaves: Leave[];
  canManage: boolean;
  actorId: string;
  loading: boolean;
}) {
  const save = useSaveWeekPlan();
  const people = useMemo(
    () => teamOn(employees, addDays(weekStart, 4)).sort((a, b) => (a.workType ?? "").localeCompare(b.workType ?? "") || a.name.localeCompare(b.name)),
    [employees, weekStart],
  );
  // Sites to plan for: active and planned projects.
  const sites = useMemo(() => projects.filter((p) => p.status === "active" || p.status === "planning").sort((a, b) => a.code.localeCompare(b.code)), [projects]);
  const saved = useMemo(() => new Map(entries.filter((e) => e.weekStart === weekStart).map((e) => [e.employeeId, e])), [entries, weekStart]);
  const toDraft = (e?: WeekPlanEntry): Draft => (!e ? { site: "", other: "" } : e.projectId ? { site: e.projectId, other: "" } : { site: OTHER, other: e.otherSite });
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  useEffect(() => setDrafts({}), [weekStart, entries]);
  const draftOf = (id: string) => drafts[id] ?? toDraft(saved.get(id));
  const dirty = Object.keys(drafts).filter((id) => JSON.stringify(drafts[id]) !== JSON.stringify(toDraft(saved.get(id))));
  const setDraft = (id: string, d: Draft) => setDrafts((x) => ({ ...x, [id]: d }));

  // Copy last week's plan into this week for anyone not planned yet.
  const copyLastWeek = (last: WeekPlanEntry[]) => {
    const next: Record<string, Draft> = { ...drafts };
    for (const e of last) if (!saved.has(e.employeeId) && people.some((p) => p.id === e.employeeId)) next[e.employeeId] = toDraft(e);
    setDrafts(next);
  };

  const submit = () => {
    const out: WeekPlanEntryInput[] = [];
    const clear: string[] = [];
    for (const id of dirty) {
      const d = drafts[id]!;
      if (!d.site || (d.site === OTHER && !d.other.trim())) clear.push(id);
      else out.push({ employeeId: id, projectId: d.site === OTHER ? null : d.site, otherSite: d.site === OTHER ? d.other.trim() : "", note: saved.get(id)?.note ?? "" });
    }
    save.mutate({ weekStart, entries: out, clear, actorId }, { onSuccess: () => toast.success("Week plan saved", { description: `Week of ${formatDate(weekStart)}` }) });
  };

  const planned = people.filter((p) => draftOf(p.id).site).length;
  let matched = 0;
  let compared = 0;
  const rows = people.map((e) => {
    const d = draftOf(e.id);
    const actual = actualOf(e, weekStart, today, marks, assignments, projectById, leaves);
    const plannedProject = d.site && d.site !== OTHER ? d.site : null;
    let match: "yes" | "no" | null = null;
    if (actual && d.site && (actual.label || actual.projectId) && actual.label !== "On leave") {
      compared++;
      const same = plannedProject ? actual.projectId === plannedProject : !actual.projectId && actual.label.toLowerCase() === d.other.trim().toLowerCase();
      if (same) matched++;
      match = same ? "yes" : "no";
    }
    return { e, d, actual, match };
  });

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>Week plan</CardTitle>
          <CardDescription>
            Week of {formatDate(weekStart)} – {formatDate(addDays(weekStart, 4))} · {planned} of {people.length} planned
            {compared > 0 ? ` · ${matched} of ${compared} went as planned` : ""}
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon-sm" aria-label="Previous week" onClick={() => onWeekChange(addDays(weekStart, -7))}><ChevronLeft /></Button>
          <Button variant="outline" size="sm" onClick={() => onWeekChange("")}>This week</Button>
          <Button variant="outline" size="icon-sm" aria-label="Next week" onClick={() => onWeekChange(addDays(weekStart, 7))}><ChevronRight /></Button>
          {canManage && (
            <>
              <CopyLastWeek weekStart={weekStart} onCopy={copyLastWeek} />
              <Button size="sm" onClick={submit} disabled={dirty.length === 0} loading={save.isPending}>
                <Save /> Save{dirty.length ? ` (${dirty.length})` : ""}
              </Button>
            </>
          )}
        </div>
      </CardHeader>
      <CardContent className="px-0 pb-0">
        {loading ? (
          <div className="space-y-2 px-5 pb-5"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-t bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-5 py-2 font-medium">Person</th>
                  <th className="px-3 py-2 font-medium">Planned site</th>
                  <th className="px-3 py-2 font-medium">Actually at</th>
                  <th className="px-5 py-2 text-right font-medium">As planned?</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ e, d, actual, match }) => (
                  <tr key={e.id} className={cn("border-t", drafts[e.id] && dirty.includes(e.id) && "bg-primary-soft/40")}>
                    <td className="px-5 py-2">
                      <p className="font-medium">{e.name}</p>
                      <p className="text-xs text-muted-foreground">{e.workType ? WORK_TYPE_LABEL[e.workType] : ""}{e.baseCity ? ` · ${e.baseCity}` : ""}</p>
                    </td>
                    <td className="px-3 py-2">
                      {canManage ? (
                        <div className="flex flex-col gap-1.5 sm:flex-row">
                          <Select aria-label={`Planned site for ${e.name}`} value={d.site} onChange={(ev) => setDraft(e.id, { site: ev.target.value, other: ev.target.value === OTHER ? d.other : "" })} className="h-9 min-w-[200px]">
                            <option value="">Not planned</option>
                            {sites.map((p) => (
                              <option key={p.id} value={p.id}>{p.code} · {p.name}</option>
                            ))}
                            <option value={OTHER}>Other place…</option>
                          </Select>
                          {d.site === OTHER && (
                            <Input aria-label={`Other place for ${e.name}`} placeholder="e.g. Head office" value={d.other} maxLength={200} onChange={(ev) => setDraft(e.id, { site: OTHER, other: ev.target.value })} className="h-9" />
                          )}
                        </div>
                      ) : d.site ? (
                        d.site === OTHER ? d.other : (projectById.get(d.site)?.code ?? "—")
                      ) : (
                        <span className="text-muted-foreground">Not planned</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {!actual ? (
                        <span className="text-xs text-muted-foreground">Week not started</span>
                      ) : actual.label ? (
                        <span>
                          {actual.label} <span className="text-xs text-muted-foreground">· {actual.source}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">No site</span>
                      )}
                    </td>
                    <td className="px-5 py-2 text-right">
                      {match === "yes" ? <Badge tone="success">Yes</Badge> : match === "no" ? <Badge tone="warning">Different</Badge> : <span className="text-xs text-muted-foreground">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Loads last week's plan on demand and copies it in. */
function CopyLastWeek({ weekStart, onCopy }: { weekStart: string; onCopy: (last: WeekPlanEntry[]) => void }) {
  const last = addDays(weekStart, -7);
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const rows = await planningService.listWeeks(last, last);
          if (rows.length === 0) toast.info("Nothing planned last week");
          onCopy(rows);
        } finally {
          setBusy(false);
        }
      }}
    >
      Copy last week
    </Button>
  );
}
