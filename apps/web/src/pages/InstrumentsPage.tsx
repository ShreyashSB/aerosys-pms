import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Ban, MoreHorizontal, Pencil, Plus, Send, Undo2, Wrench, CheckCircle2, Hammer, FileCheck2 } from "lucide-react";
import { useCurrentUser } from "@/auth/AuthContext";
import { can } from "@/auth/permissions";
import { useScopedData } from "@/hooks/useAppData";
import { useUrlState } from "@/hooks/useUrlState";
import { useSetInstrumentStatus } from "@/hooks/mutations";
import { PageHeader } from "@/components/common/PageHeader";
import { DataTable, type Column } from "@/components/common/DataTable";
import { FilterBar, SearchInput } from "@/components/common/FilterBar";
import { EmptyState, ErrorState } from "@/components/common/States";
import { StatCard } from "@/components/common/StatCard";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { INSTRUMENT_STATUS, InstrumentStatusBadge } from "@/components/common/StatusBadges";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { AssignInstrumentDialog, INSTRUMENT_CATEGORIES, InstrumentFormDialog, ReturnInstrumentDialog } from "@/features/instruments/InstrumentDialogs";
import { instrumentPerDayValue } from "@/domain/assumptions";
import { addDays, todayISO } from "@/lib/dates";
import { formatDate, formatINR, formatINRShort } from "@/lib/format";
import { includesText, sum } from "@/lib/utils";
import type { Instrument, InstrumentStatus } from "@/types/models";

export function InstrumentsPage() {
  const { user } = useCurrentUser();
  const data = useScopedData();
  // Waits only for the lists this page shows, not all of them.
  const loading = data.waitingFor("instruments", "projects", "employees", "assignments");
  const filters = useUrlState(["q", "status", "category", "project", "location"] as const);
  const f = filters.values;
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Instrument | undefined>();
  const [assigning, setAssigning] = useState<Instrument | null>(null);
  const [statusChange, setStatusChange] = useState<{ ins: Instrument; status: "maintenance" | "retired" | "available" } | null>(null);
  const [returning, setReturning] = useState<Instrument | null>(null);
  const setStatus = useSetInstrumentStatus();
  const manage = can(user.role, "instrument.manage");
  const isEngineer = user.role === "site_engineer";

  const base = data.scopedInstruments;
  // On a project the instrument is at that project's site; otherwise wherever it is stored.
  const locationOf = (i: Instrument) => (i.assignedProjectId ? data.projectById.get(i.assignedProjectId)?.site ?? "Project site" : i.currentLocation);
  // Every place an instrument is right now (stores and project sites), for the location filter.
  const locations = useMemo(() => [...new Set(base.map(locationOf).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [base, data.projectById]);
  const rows = useMemo(
    () =>
      base.filter(
        (i) =>
          (!f.status || i.status === f.status) &&
          (!f.category || i.category === f.category) &&
          (!f.project || i.assignedProjectId === f.project) &&
          (!f.location || locationOf(i) === f.location) &&
          includesText([i.name, i.code, i.serialNumber, data.employeeById.get(i.assignedEngineerId ?? "")?.name], f.q),
      ),
    [base, f, data.employeeById, data.projectById],
  );

  const columns: Column<Instrument>[] = [
    {
      key: "name",
      header: "Instrument",
      sortValue: (i) => i.name,
      cell: (i) => (
        <div className="min-w-44">
          <p className="font-medium">{i.name}</p>
          <p className="text-xs text-muted-foreground">
            {i.code} · SN <span className="font-mono">{i.serialNumber}</span>
            {/* Category has its own column only on extra-wide screens. */}
            <span className="2xl:hidden"> · {i.category}</span>
          </p>
          <CalibrationLine instrument={i} />
        </div>
      ),
    },
    { key: "category", header: "Category", sortValue: (i) => i.category, cell: (i) => i.category, className: "hidden whitespace-nowrap 2xl:table-cell" },
    ...(can(user.role, "finance.view") || manage
      ? [
          {
            key: "value",
            header: "Asset value",
            align: "right" as const,
            sortValue: (i: Instrument) => i.assetValue,
            hideOnMobile: true,
            cell: (i: Instrument) => (
              <div className="tabular">
                <p>{formatINR(i.assetValue)}</p>
                <p className="text-xs text-muted-foreground">{formatINR(instrumentPerDayValue(i))} / day</p>
              </div>
            ),
          },
        ]
      : []),
    { key: "status", header: "Status", sortValue: (i) => i.status, cell: (i) => <InstrumentStatusBadge status={i.status} /> },
    { key: "engineer", header: "Assigned engineer", sortValue: (i) => data.employeeById.get(i.assignedEngineerId ?? "")?.name ?? "~", cell: (i) => data.employeeById.get(i.assignedEngineerId ?? "")?.name ?? <span className="text-muted-foreground">—</span> },
    {
      key: "project",
      header: "Assigned project",
      sortValue: (i) => data.projectById.get(i.assignedProjectId ?? "")?.name ?? "~",
      cell: (i) => (
        <div>
          {i.assignedProjectId ? (
            <Link to={`/projects/${i.assignedProjectId}?tab=instruments`} className="hover:text-primary hover:underline">{data.projectById.get(i.assignedProjectId)?.name}</Link>
          ) : (
            <span className="text-muted-foreground">{i.notes || "—"}</span>
          )}
          {/* Location has its own column only on extra-wide screens. */}
          <p className="text-xs text-muted-foreground 2xl:hidden">{locationOf(i)}</p>
        </div>
      ),
    },
    {
      key: "location",
      header: "Location",
      sortValue: (i) => locationOf(i),
      className: "hidden 2xl:table-cell",
      cell: (i) => (i.assignedProjectId ? <span>{locationOf(i)}</span> : <span className="text-muted-foreground">{locationOf(i)}</span>),
    },
    ...(manage
      ? [
          {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            align: "right" as const,
            className: "whitespace-nowrap",
            cell: (i: Instrument) => (
              <div className="flex items-center justify-end gap-1">
                {i.status === "available" && (
                  <Button size="sm" variant="outline" onClick={() => setAssigning(i)}><Send /> Assign</Button>
                )}
                {i.status === "assigned" && (
                  <Button size="sm" variant="outline" onClick={() => setReturning(i)}>
                    <Undo2 /> Return
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${i.name}`}><MoreHorizontal /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onSelect={() => { setEditing(i); setFormOpen(true); }}><Pencil /> Edit details</DropdownMenuItem>
                    {i.status === "assigned" && <DropdownMenuItem onSelect={() => setAssigning(i)}><Send /> Reassign</DropdownMenuItem>}
                    <DropdownMenuSeparator />
                    {i.status !== "available" && i.status !== "assigned" && (
                      <DropdownMenuItem onSelect={() => setStatusChange({ ins: i, status: "available" })}><CheckCircle2 /> Mark available</DropdownMenuItem>
                    )}
                    {i.status !== "maintenance" && i.status !== "retired" && (
                      <DropdownMenuItem onSelect={() => setStatusChange({ ins: i, status: "maintenance" })}><Hammer /> Send for maintenance</DropdownMenuItem>
                    )}
                    {i.status !== "retired" && (
                      <DropdownMenuItem destructive onSelect={() => setStatusChange({ ins: i, status: "retired" })}><Ban /> Retire</DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ),
          },
        ]
      : []),
  ];

  const error = data.errorFor("instruments", "projects", "employees", "assignments");
  if (error) return <ErrorState error={error} onRetry={data.retry} />;
  const count = (s: InstrumentStatus) => base.filter((i) => i.status === s).length;
  const statusCopy = {
    available: { title: "Mark instrument available?", label: "Mark available", desc: "The instrument will be returned to the store and can be assigned again." },
    maintenance: { title: "Send for maintenance?", label: "Send for maintenance", desc: "The instrument will be recalled from any project and marked under maintenance / calibration." },
    retired: { title: "Retire instrument?", label: "Retire", desc: "Retired instruments cannot be assigned. Any active deployment will be closed." },
  } as const;

  return (
    <div>
      <PageHeader
        title={isEngineer ? "My Instruments" : "Instruments & Equipment"}
        description={isEngineer ? "Instruments currently issued to you." : "Track testing instruments and tools across sites."}
        breadcrumbs={[{ label: "Dashboard", to: "/" }, { label: "Instruments" }]}
        actions={manage && <Button onClick={() => { setEditing(undefined); setFormOpen(true); }}><Plus /> Add instrument</Button>}
      />
      {!isEngineer && (
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
          <StatCard label="Total instruments" value={base.length} loading={loading} hint={`${formatINRShort(sum(base, (i) => i.assetValue))} asset value`} />
          <StatCard label="Available" value={count("available")} loading={loading} />
          <StatCard label="Assigned" value={count("assigned")} loading={loading} />
          <StatCard label="Maintenance" value={count("maintenance")} loading={loading} />
          <StatCard label="Retired" value={count("retired")} loading={loading} />
        </div>
      )}
      <FilterBar onReset={filters.reset} showReset={filters.active} total={loading ? undefined : base.length}>
        <SearchInput value={f.q} onChange={(v) => filters.set("q", v)} placeholder="Search name, ID, serial, engineer…" />
        <Select value={f.status} onChange={(e) => filters.set("status", e.target.value)} className="w-auto" aria-label="Filter by status">
          <option value="">All statuses</option>
          {(Object.keys(INSTRUMENT_STATUS) as InstrumentStatus[]).map((s) => (<option key={s} value={s}>{INSTRUMENT_STATUS[s].label}</option>))}
        </Select>
        <Select value={f.category} onChange={(e) => filters.set("category", e.target.value)} className="w-auto" aria-label="Filter by category">
          <option value="">All categories</option>
          {INSTRUMENT_CATEGORIES.map((c) => (<option key={c}>{c}</option>))}
        </Select>
        {!isEngineer && (
          <Select value={f.project} onChange={(e) => filters.set("project", e.target.value)} className="w-auto max-w-56" aria-label="Filter by project">
            <option value="">All projects</option>
            {data.scopedProjects.filter((p) => p.status === "active" || p.status === "on_hold").map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
          </Select>
        )}
        {locations.length > 1 && (
          <Select value={f.location} onChange={(e) => filters.set("location", e.target.value)} className="w-auto max-w-56" aria-label="Filter by location">
            <option value="">All locations</option>
            {locations.map((l) => (<option key={l} value={l}>{l}</option>))}
          </Select>
        )}
      </FilterBar>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(i) => i.id}
        loading={loading}
        initialSort={{ key: "name", dir: "asc" }}
        mobileCard={(i) => {
          const engineer = data.employeeById.get(i.assignedEngineerId ?? "")?.name;
          const project = i.assignedProjectId ? data.projectById.get(i.assignedProjectId)?.name : null;
          return (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{i.name}</p>
                  <p className="text-xs text-muted-foreground">{i.code} · {i.category}</p>
                  <CalibrationLine instrument={i} />
                </div>
                <InstrumentStatusBadge status={i.status} />
              </div>
              <p className="text-xs text-muted-foreground">
                {project ? <>{engineer ?? "—"} · {project}</> : locationOf(i)}
              </p>
              {manage && <div className="flex justify-end">{columns.find((c) => c.key === "actions")?.cell(i)}</div>}
            </div>
          );
        }}
        empty={<EmptyState icon={<Wrench />} title={isEngineer ? "No instruments issued to you" : "No instruments found"} description={filters.active ? "Try changing the filters." : undefined} />}
      />
      <InstrumentFormDialog open={formOpen} onOpenChange={setFormOpen} instrument={editing} />
      <AssignInstrumentDialog open={!!assigning} onOpenChange={(o) => !o && setAssigning(null)} instrument={assigning} />
      <ReturnInstrumentDialog instrument={returning} onOpenChange={(o) => !o && setReturning(null)} />
      <ConfirmDialog
        open={!!statusChange}
        onOpenChange={(o) => !o && setStatusChange(null)}
        title={statusChange ? statusCopy[statusChange.status].title : ""}
        description={statusChange && <><strong>{statusChange.ins.name}</strong> ({statusChange.ins.code}). {statusCopy[statusChange.status].desc}</>}
        confirmLabel={statusChange ? statusCopy[statusChange.status].label : ""}
        destructive={statusChange?.status === "retired"}
        noteLabel={statusChange?.status === "available" ? undefined : "Note (optional)"}
        loading={setStatus.isPending}
        onConfirm={(note) =>
          statusChange &&
          setStatus.mutate(
            { id: statusChange.ins.id, status: statusChange.status, notes: statusChange.status === "available" ? "" : note || undefined },
            { onSuccess: () => { toast.success(`${statusChange.ins.name}: ${INSTRUMENT_STATUS[statusChange.status].label}`); setStatusChange(null); } },
          )
        }
      />
    </div>
  );
}

/**
 * "Calibration due 12 Mar 2027" from the renewal date: amber when it is due within 30 days, red once overdue.
 * With no renewal date, a certificate on file is still mentioned; with neither, nothing is shown.
 */
function CalibrationLine({ instrument }: { instrument: Instrument }) {
  const due = instrument.calibrationRenewalDate ?? null;
  if (!due && !instrument.calibration) return null;
  const today = todayISO();
  const tone = !due ? "text-muted-foreground" : due < today ? "text-danger" : due <= addDays(today, 30) ? "text-warning" : "text-success";
  const text = !due ? "Calibration certificate on file" : due < today ? `Calibration overdue since ${formatDate(due)}` : `Calibration due ${formatDate(due)}`;
  return (
    <p className={`mt-0.5 flex items-center gap-1 text-xs ${tone}`}>
      <FileCheck2 className="size-3" /> {text}
    </p>
  );
}
