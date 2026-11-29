import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarCheck, ChevronLeft, Clock, ChevronRight, Save, Undo2, UserCheck, X } from "lucide-react";
import { useCurrentUser } from "@/auth/AuthContext";
import { useAppData } from "@/hooks/useAppData";
import { useAttendanceMarks } from "@/hooks/queries";
import { useSaveAttendanceDay } from "@/hooks/mutations";
import { markProblem, normaliseMark } from "@/services/attendanceService";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { EmptyState, ErrorState } from "@/components/common/States";
import { SearchInput } from "@/components/common/FilterBar";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { addDays, todayISO } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { cn, includesText } from "@/lib/utils";
import type { AttendanceMarkInput, AttendanceMarkStatus, Employee, Project } from "@/types/models";
import { OTHER_SITE, formatHours, hoursWorked, projectLabel, sameMark, siteOptions, toInput } from "./shared";

type Draft = Map<string, AttendanceMarkInput | null>;

/**
 * One day's sheet: every current employee with Present / Absent, the site they worked at and their in and out
 * times. Changes stay on screen until "Save day", which sends the whole day in one go.
 */
export function DaySheet({ date, onDateChange }: { date: string; onDateChange: (date: string) => void }) {
  const { user } = useCurrentUser();
  const data = useAppData();
  const loadingPeople = data.waitingFor("employees", "projects", "assignments");
  const marksQ = useAttendanceMarks({ from: date, to: date });
  const save = useSaveAttendanceDay();
  const today = todayISO();

  const [draft, setDraft] = useState<Draft>(new Map());
  const [otherOpen, setOtherOpen] = useState<Set<string>>(new Set());
  const [problems, setProblems] = useState<Map<string, string>>(new Map());
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [pendingDate, setPendingDate] = useState<string | null>(null);
  const [fill, setFill] = useState({ site: "", inTime: "", outTime: "" });
  const [fillOpen, setFillOpen] = useState(false);

  // The saved marks for this date (placeholder data from the previous date is ignored while the new one loads).
  const fresh = !marksQ.isPlaceholderData && !!marksQ.data;
  const saved = useMemo(() => new Map((fresh ? marksQ.data! : []).filter((m) => m.date === date).map((m) => [m.employeeId, toInput(m)])), [fresh, marksQ.data, date]);
  const value = (id: string) => (draft.has(id) ? (draft.get(id) ?? undefined) : saved.get(id));
  const changed = [...draft.keys()].filter((id) => !sameMark(draft.get(id) ?? undefined, saved.get(id)));
  const dirty = changed.length > 0;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Current staff, plus anyone who left but already has a mark on this day.
  const people = useMemo(
    () => data.employees.filter((e) => e.status !== "inactive" || saved.has(e.id)).sort((a, b) => a.name.localeCompare(b.name)),
    [data.employees, saved],
  );
  const departments = [...new Set(people.map((e) => e.department))].sort();
  const shown = people.filter((e) => (!dept || e.department === dept) && includesText([e.name, e.code, e.designation], q));

  // The site someone is on: their one open assignment on a running project, if they have exactly one.
  const usualSite = useMemo(() => {
    const running = new Set(data.projects.filter((p) => p.status === "active" || p.status === "planning" || p.status === "on_hold").map((p) => p.id));
    const map = new Map<string, string[]>();
    for (const a of data.assignments) if (!a.endDate && running.has(a.projectId)) map.set(a.employeeId, [...(map.get(a.employeeId) ?? []), a.projectId]);
    return (id: string) => {
      const list = [...new Set(map.get(id) ?? [])];
      return list.length === 1 ? list[0]! : null;
    };
  }, [data.assignments, data.projects]);

  const kept = new Set([...saved.values()].flatMap((m) => (m.projectId ? [m.projectId] : [])));
  const sites = siteOptions(data.projects, kept);

  const setMark = (id: string, next: AttendanceMarkInput | null) => {
    setDraft((d) => new Map(d).set(id, next));
    setProblems((p) => {
      if (!p.has(id)) return p;
      const n = new Map(p);
      n.delete(id);
      return n;
    });
  };
  const blank = (id: string, status: AttendanceMarkStatus): AttendanceMarkInput => ({
    employeeId: id,
    status,
    projectId: status === "present" ? usualSite(id) : null,
    otherSite: "",
    inTime: null,
    outTime: null,
    remarks: "",
  });
  const setStatus = (id: string, status: AttendanceMarkStatus) => {
    const cur = value(id);
    if (cur?.status === status) return setMark(id, null); // tapping the chosen one again clears the mark
    setMark(id, cur ? { ...cur, status } : blank(id, status));
  };
  const patch = (id: string, change: Partial<AttendanceMarkInput>) => {
    const cur = value(id) ?? blank(id, "present");
    setMark(id, { ...cur, ...change });
  };

  const unmarked = shown.filter((e) => !value(e.id));
  const markRestPresent = () => setDraft((d) => {
    const n = new Map(d);
    for (const e of unmarked) n.set(e.id, blank(e.id, "present"));
    return n;
  });
  const presentShown = shown.filter((e) => value(e.id)?.status === "present");
  const applyFill = () => {
    setDraft((d) => {
      const n = new Map(d);
      for (const e of presentShown) {
        const cur = value(e.id)!;
        n.set(e.id, {
          ...cur,
          ...(fill.site === OTHER_SITE ? {} : fill.site ? { projectId: fill.site, otherSite: "" } : {}),
          ...(fill.inTime ? { inTime: fill.inTime } : {}),
          ...(fill.outTime ? { outTime: fill.outTime } : {}),
        });
      }
      return n;
    });
    toast.success(`Filled in for ${presentShown.length} ${presentShown.length === 1 ? "person" : "people"} marked present`);
  };

  const discard = () => {
    setDraft(new Map());
    setOtherOpen(new Set());
    setProblems(new Map());
  };

  const goTo = (next: string) => {
    if (next > today) return;
    if (dirty) setPendingDate(next);
    else {
      discard();
      onDateChange(next);
    }
  };

  const submit = () => {
    const marks: AttendanceMarkInput[] = [];
    const clear: string[] = [];
    const found = new Map<string, string>();
    for (const id of changed) {
      const m = draft.get(id);
      if (!m) {
        if (saved.has(id)) clear.push(id);
        continue;
      }
      const clean = normaliseMark(m);
      const problem = markProblem(clean);
      if (problem) found.set(id, problem);
      marks.push(clean);
    }
    if (found.size) {
      setProblems(found);
      toast.error(`Check ${found.size === 1 ? "one row" : `${found.size} rows`} before saving`, { description: [...found.values()][0] });
      return;
    }
    save.mutate(
      { date, marks, clear, actorId: user.employeeId },
      {
        onSuccess: () => {
          toast.success(`Attendance saved for ${formatDate(date)}`, { description: `${marks.length + clear.length} ${marks.length + clear.length === 1 ? "change" : "changes"}` });
          discard();
        },
      },
    );
  };

  if (marksQ.error) return <ErrorState error={marksQ.error} onRetry={() => void marksQ.refetch()} />;
  const loading = loadingPeople || !fresh;

  const counts = { present: 0, absent: 0, none: 0 };
  for (const e of people) {
    const v = value(e.id);
    if (!v) counts.none++;
    else counts[v.status]++;
  }

  return (
    <div className="space-y-4">
      {/* Date */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => goTo(addDays(date, -1))} aria-label="Previous day">
            <ChevronLeft />
          </Button>
          <Input type="date" value={date} max={today} onChange={(e) => e.target.value && goTo(e.target.value)} className="w-auto" aria-label="Date" />
          <Button variant="outline" size="icon" onClick={() => goTo(addDays(date, 1))} disabled={date >= today} aria-label="Next day">
            <ChevronRight />
          </Button>
        </div>
        {date !== today && (
          <Button variant="ghost" size="sm" onClick={() => goTo(today)}>
            Today
          </Button>
        )}
        <p className="text-sm text-muted-foreground">
          {new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </p>
        <div className="flex flex-wrap gap-1.5 text-xs font-medium md:ml-auto">
          <span className="rounded-full bg-success-soft px-2.5 py-1 text-success">{counts.present} present</span>
          <span className="rounded-full bg-danger-soft px-2.5 py-1 text-danger">{counts.absent} absent</span>
          <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">{counts.none} not marked</span>
        </div>
      </div>

      {/* Search and quick fill */}
      <div className="space-y-2 rounded-lg border bg-surface p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="grid grid-cols-[1fr_auto] gap-2 sm:contents">
            <SearchInput value={q} onChange={setQ} placeholder="Search name or ID…" />
            <Select value={dept} onChange={(e) => setDept(e.target.value)} className="w-40 sm:w-auto" aria-label="Filter by department">
              <option value="">All departments</option>
              {departments.map((d) => (<option key={d}>{d}</option>))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:ml-auto sm:flex">
            <Button variant="outline" onClick={markRestPresent} disabled={loading || unmarked.length === 0}>
              <UserCheck /> Mark {unmarked.length > 0 && unmarked.length < shown.length ? `other ${unmarked.length}` : "all"} present
            </Button>
            {/* Phones: the fill-in row folds away behind this button. */}
            <Button variant="outline" onClick={() => setFillOpen((o) => !o)} aria-expanded={fillOpen} className="lg:hidden">
              <Clock /> Fill site &amp; times
            </Button>
          </div>
        </div>
        <div className={cn("flex flex-col gap-2 border-t pt-2 sm:flex-row sm:flex-wrap sm:items-center", !fillOpen && "max-lg:hidden")}>
          <span className="text-xs font-medium text-muted-foreground">For everyone marked present:</span>
          <SiteSelect value={fill.site} onChange={(v) => setFill((f) => ({ ...f, site: v }))} sites={sites} placeholder="Keep each site" allowOther={false} className="sm:w-64" />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Input type="time" value={fill.inTime} onChange={(e) => setFill((f) => ({ ...f, inTime: e.target.value }))} className="sm:w-32" aria-label="In time for everyone" />
            <Input type="time" value={fill.outTime} onChange={(e) => setFill((f) => ({ ...f, outTime: e.target.value }))} className="sm:w-32" aria-label="Out time for everyone" />
          </div>
          <Button variant="secondary" onClick={applyFill} disabled={presentShown.length === 0 || (!fill.site && !fill.inTime && !fill.outTime)}>
            Apply to {presentShown.length} present
          </Button>
        </div>
      </div>

      {/* The people */}
      {loading ? (
        <div className="space-y-2 rounded-lg border bg-surface p-3">
          {Array.from({ length: 6 }).map((_, i) => (<Skeleton key={i} className="h-12 w-full" />))}
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-lg border bg-surface">
          <EmptyState icon={<CalendarCheck />} title="Nobody matches" description="Change the search or department to see more people." />
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-surface">
          <div className="hidden grid-cols-[minmax(11rem,1.3fr)_11rem_minmax(12rem,1.5fr)_8.5rem_8.5rem_3.5rem_minmax(8rem,1fr)_2.25rem] gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground lg:grid">
            <span>Employee</span>
            <span>Present / absent</span>
            <span>Site</span>
            <span>In</span>
            <span>Out</span>
            <span>Hours</span>
            <span>Remarks</span>
            <span />
          </div>
          <ul className="divide-y">
            {shown.map((e) => (
              <MarkRow
                key={e.id}
                employee={e}
                mark={value(e.id)}
                changed={changed.includes(e.id)}
                problem={problems.get(e.id)}
                sites={sites}
                otherOpen={otherOpen.has(e.id)}
                onOther={(open) => setOtherOpen((s) => { const n = new Set(s); if (open) n.add(e.id); else n.delete(e.id); return n; })}
                onStatus={(s) => setStatus(e.id, s)}
                onPatch={(c) => patch(e.id, c)}
                onClear={() => setMark(e.id, null)}
              />
            ))}
          </ul>
        </div>
      )}

      {/* Save bar: sticks to the bottom of the screen while there are unsaved changes (above the phone tab bar). */}
      {dirty && (
        <div
          data-slot="save-bar"
          className="sticky bottom-4 z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-surface p-3 shadow-lg max-lg:in-data-[view=field]:bottom-[calc(4.5rem+env(safe-area-inset-bottom))]"
        >
          <p className="mr-auto text-sm">
            <span className="font-medium">{changed.length} unsaved {changed.length === 1 ? "change" : "changes"}</span>
            <span className="text-muted-foreground"> for {formatDate(date)}</span>
          </p>
          <div className="ml-auto flex gap-2">
            <Button variant="ghost" onClick={discard} disabled={save.isPending}>
              <Undo2 /> Discard
            </Button>
            <Button onClick={submit} loading={save.isPending}>
              <Save /> Save day
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingDate !== null}
        onOpenChange={(o) => !o && setPendingDate(null)}
        title="Leave without saving?"
        description={`You have ${changed.length} unsaved ${changed.length === 1 ? "change" : "changes"} for ${formatDate(date)}. They will be lost.`}
        confirmLabel="Discard changes"
        destructive
        onConfirm={() => {
          discard();
          if (pendingDate) onDateChange(pendingDate);
          setPendingDate(null);
        }}
      />
    </div>
  );
}

function SiteSelect({
  value,
  onChange,
  sites,
  placeholder,
  allowOther = true,
  className,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  sites: { running: Project[]; closed: Project[] };
  placeholder: string;
  allowOther?: boolean;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} className={className} aria-label="Site" disabled={disabled}>
      <option value="">{placeholder}</option>
      {sites.running.length > 0 && (
        <optgroup label="Running projects">
          {sites.running.map((p) => (<option key={p.id} value={p.id}>{projectLabel(p)}</option>))}
        </optgroup>
      )}
      {sites.closed.length > 0 && (
        <optgroup label="Closed projects">
          {sites.closed.map((p) => (<option key={p.id} value={p.id}>{projectLabel(p)}</option>))}
        </optgroup>
      )}
      {allowOther && <option value={OTHER_SITE}>Other place (type it)…</option>}
    </Select>
  );
}

function MarkRow({
  employee: e,
  mark,
  changed,
  problem,
  sites,
  otherOpen,
  onOther,
  onStatus,
  onPatch,
  onClear,
}: {
  employee: Employee;
  mark: AttendanceMarkInput | undefined;
  changed: boolean;
  problem?: string;
  sites: { running: Project[]; closed: Project[] };
  otherOpen: boolean;
  onOther: (open: boolean) => void;
  onStatus: (s: AttendanceMarkStatus) => void;
  onPatch: (c: Partial<AttendanceMarkInput>) => void;
  onClear: () => void;
}) {
  const present = mark?.status === "present";
  const showOther = present && !mark?.projectId && (otherOpen || !!mark?.otherSite);
  const siteValue = mark?.projectId ?? (showOther ? OTHER_SITE : "");
  const off = !present;

  const statusButton = (s: AttendanceMarkStatus, label: string) => {
    const on = mark?.status === s;
    return (
      <button
        type="button"
        onClick={() => onStatus(s)}
        aria-pressed={on}
        className={cn(
          "h-10 flex-1 cursor-pointer rounded-md border px-3 text-sm font-medium transition-colors md:h-9",
          on
            ? s === "present"
              ? "border-success bg-success text-success-foreground"
              : "border-danger bg-danger text-danger-foreground"
            : "border-input bg-surface text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        {label}
      </button>
    );
  };

  return (
    <li
      className={cn(
        "grid grid-cols-1 gap-2 px-3 py-3 lg:grid-cols-[minmax(11rem,1.3fr)_11rem_minmax(12rem,1.5fr)_8.5rem_8.5rem_3.5rem_minmax(8rem,1fr)_2.25rem] lg:items-center lg:py-2",
        changed && "bg-primary-soft/40",
      )}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {e.name}
            {changed && <span className="ml-1.5 align-middle text-xs font-normal text-primary">• unsaved</span>}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {e.code} · {e.designation}
            {e.status === "on_leave" && " · on leave"}
            {e.status === "inactive" && " · left"}
          </p>
        </div>
        {mark && (
          <Button variant="ghost" size="icon-sm" onClick={onClear} aria-label={`Clear ${e.name}'s mark`} className="lg:hidden">
            <X />
          </Button>
        )}
      </div>
      <div className="flex gap-1.5">
        {statusButton("present", "Present")}
        {statusButton("absent", "Absent")}
      </div>
      {/* Phones: the site, times and remarks only once someone is marked present. Laptops: always, greyed out until then. */}
      <div className={cn("min-w-0 space-y-1.5", off && "max-lg:hidden")}>
        <SiteSelect
          value={siteValue}
          onChange={(v) => {
            if (v === OTHER_SITE) {
              onOther(true);
              onPatch({ projectId: null });
            } else {
              onOther(false);
              onPatch({ projectId: v || null, otherSite: "" });
            }
          }}
          sites={sites}
          placeholder={off ? "—" : "No site"}
          disabled={off}
          className="w-full"
        />
        {showOther && (
          <Input value={mark?.otherSite ?? ""} onChange={(ev) => onPatch({ otherSite: ev.target.value })} placeholder="e.g. Head office, Store" aria-label="Other place" autoFocus={otherOpen && !mark?.otherSite} />
        )}
      </div>
      <div className={cn("grid grid-cols-[1fr_1fr_auto] items-center gap-2 lg:contents", off && "max-lg:hidden")}>
        <label className="flex min-w-0 flex-col gap-0.5 lg:block">
          <span className="text-xs text-muted-foreground lg:sr-only">In</span>
          <Input type="time" value={mark?.inTime ?? ""} onChange={(ev) => onPatch({ inTime: ev.target.value || null })} disabled={off} aria-invalid={!!problem} />
        </label>
        <label className="flex min-w-0 flex-col gap-0.5 lg:block">
          <span className="text-xs text-muted-foreground lg:sr-only">Out</span>
          <Input type="time" value={mark?.outTime ?? ""} onChange={(ev) => onPatch({ outTime: ev.target.value || null })} disabled={off} aria-invalid={!!problem} />
        </label>
        <span className="self-end whitespace-nowrap pb-2 text-sm tabular-nums text-muted-foreground lg:self-auto lg:pb-0">{present ? formatHours(hoursWorked(mark!)) : "—"}</span>
      </div>
      <div className={cn(!mark && "max-lg:hidden")}>
        <Input value={mark?.remarks ?? ""} onChange={(ev) => onPatch({ remarks: ev.target.value })} placeholder={mark ? "Remarks" : ""} disabled={!mark} aria-label="Remarks" maxLength={500} />
      </div>
      <div className="hidden lg:block">
        {mark && (
          <Button variant="ghost" size="icon-sm" onClick={onClear} aria-label={`Clear ${e.name}'s mark`}>
            <X />
          </Button>
        )}
      </div>
      {problem && <p className="text-xs text-danger lg:col-span-full">{problem}</p>}
    </li>
  );
}
