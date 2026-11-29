import { useMemo } from "react";
import { CalendarCheck, Download } from "lucide-react";
import { useAppData } from "@/hooks/useAppData";
import { useAttendanceMarks } from "@/hooks/queries";
import { DataTable, type Column } from "@/components/common/DataTable";
import { FilterBar, SearchInput } from "@/components/common/FilterBar";
import { EmptyState, ErrorState } from "@/components/common/States";
import { StatCard } from "@/components/common/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { downloadCsv, toCsv } from "@/lib/csv";
import { todayISO } from "@/lib/dates";
import { formatDate, formatNumber } from "@/lib/format";
import { includesText } from "@/lib/utils";
import type { AttendanceMark } from "@/types/models";
import { formatHours, formatTime, hoursWorked, projectLabel, siteText } from "./shared";

export interface RecordFilters {
  q: string;
  from: string;
  to: string;
  employee: string;
  site: string;
  status: string;
}

/** Saved marks over a date range, with filters and a CSV export. A row opens that day's sheet. */
export function AttendanceRecords({
  filters: f,
  setFilter,
  resetFilters,
  filtersActive,
  onOpenDay,
}: {
  filters: RecordFilters;
  setFilter: (key: keyof RecordFilters, value: string) => void;
  resetFilters: () => void;
  filtersActive: boolean;
  onOpenDay: (date: string) => void;
}) {
  const data = useAppData();
  const today = todayISO();
  const from = f.from || `${today.slice(0, 7)}-01`;
  const to = f.to || today;
  const badRange = to < from;
  const marksQ = useAttendanceMarks({ from, to: badRange ? from : to });
  const loading = data.waitingFor("employees", "projects") || marksQ.isLoading;

  const all = marksQ.data ?? [];
  const rows = useMemo(
    () =>
      all
        .filter(
          (m) =>
            m.date >= from &&
            m.date <= to &&
            (!f.employee || m.employeeId === f.employee) &&
            (!f.status || m.status === f.status) &&
            (!f.site || (f.site === "__none" ? !m.projectId && !m.otherSite : m.projectId === f.site)) &&
            includesText([data.employeeById.get(m.employeeId)?.name, data.employeeById.get(m.employeeId)?.code, siteText(m, data.projectById), m.remarks], f.q),
        )
        .sort((a, b) => b.date.localeCompare(a.date) || (data.employeeById.get(a.employeeId)?.name ?? "").localeCompare(data.employeeById.get(b.employeeId)?.name ?? "")),
    [all, from, to, f, data.employeeById, data.projectById],
  );

  const present = rows.filter((m) => m.status === "present");
  const hours = present.map(hoursWorked).filter((h): h is number => h !== null);
  const people = new Set(rows.map((m) => m.employeeId)).size;

  const employeeOptions = [...new Set(all.map((m) => m.employeeId))]
    .map((id) => data.employeeById.get(id))
    .filter((e) => !!e)
    .sort((a, b) => a.name.localeCompare(b.name));
  const siteIds = [...new Set(all.flatMap((m) => (m.projectId ? [m.projectId] : [])))];
  const siteOptionsList = siteIds.map((id) => data.projectById.get(id)).filter((p) => !!p).sort((a, b) => a.name.localeCompare(b.name));

  const name = (m: AttendanceMark) => data.employeeById.get(m.employeeId)?.name ?? "Unknown";
  const columns: Column<AttendanceMark>[] = [
    { key: "date", header: "Date", cell: (m) => formatDate(m.date), sortValue: (m) => m.date },
    {
      key: "employee",
      header: "Employee",
      cell: (m) => (
        <div className="min-w-0">
          <p className="font-medium">{name(m)}</p>
          <p className="text-xs text-muted-foreground">{data.employeeById.get(m.employeeId)?.code}</p>
        </div>
      ),
      sortValue: name,
    },
    { key: "status", header: "Status", cell: (m) => <StatusBadge mark={m} />, sortValue: (m) => m.status },
    { key: "site", header: "Site", cell: (m) => siteText(m, data.projectById), sortValue: (m) => siteText(m, data.projectById) },
    { key: "in", header: "In", cell: (m) => formatTime(m.inTime), sortValue: (m) => m.inTime ?? "" },
    { key: "out", header: "Out", cell: (m) => formatTime(m.outTime), sortValue: (m) => m.outTime ?? "" },
    { key: "hours", header: "Hours", align: "right", cell: (m) => formatHours(hoursWorked(m)), sortValue: (m) => hoursWorked(m) ?? -1 },
    { key: "remarks", header: "Remarks", cell: (m) => <span className="text-muted-foreground">{m.remarks || "—"}</span>, hideOnMobile: true },
  ];

  const exportCsv = () =>
    downloadCsv(
      `aerosys-attendance-${from}-to-${to}`,
      toCsv(rows, [
        { header: "Date", value: (m) => m.date },
        { header: "Employee ID", value: (m) => data.employeeById.get(m.employeeId)?.code ?? "" },
        { header: "Employee", value: name },
        { header: "Status", value: (m) => (m.status === "present" ? "Present" : "Absent") },
        { header: "Site", value: (m) => (m.projectId ? siteText(m, data.projectById) : m.otherSite) },
        { header: "In", value: (m) => m.inTime ?? "" },
        { header: "Out", value: (m) => m.outTime ?? "" },
        { header: "Hours", value: (m) => hoursWorked(m) ?? "" },
        { header: "Remarks", value: (m) => m.remarks },
      ]),
    );

  if (marksQ.error) return <ErrorState error={marksQ.error} onRetry={() => void marksQ.refetch()} />;

  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Present (days)" value={formatNumber(present.length)} hint={`${formatDate(from)} – ${formatDate(to)}`} loading={loading} />
        <StatCard label="Absent (days)" value={formatNumber(rows.length - present.length)} loading={loading} />
        <StatCard label="People" value={formatNumber(people)} hint="with at least one mark" loading={loading} />
        <StatCard label="Average day" value={hours.length ? formatHours(hours.reduce((a, b) => a + b, 0) / hours.length) : "—"} hint="where in and out are filled" loading={loading} />
      </div>

      <FilterBar onReset={resetFilters} showReset={filtersActive}>
        <SearchInput value={f.q} onChange={(v) => setFilter("q", v)} placeholder="Search name, site, remarks…" />
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Input type="date" value={from} max={today} onChange={(e) => setFilter("from", e.target.value)} className="w-auto" aria-label="From date" />
          <span>to</span>
          <Input type="date" value={to} max={today} onChange={(e) => setFilter("to", e.target.value)} className="w-auto" aria-label="To date" aria-invalid={badRange} />
        </div>
        <Select value={f.employee} onChange={(e) => setFilter("employee", e.target.value)} className="w-auto max-w-56" aria-label="Filter by employee">
          <option value="">All employees</option>
          {employeeOptions.map((e) => (<option key={e.id} value={e.id}>{e.name}</option>))}
        </Select>
        <Select value={f.site} onChange={(e) => setFilter("site", e.target.value)} className="w-auto max-w-64" aria-label="Filter by site">
          <option value="">All sites</option>
          {siteOptionsList.map((p) => (<option key={p.id} value={p.id}>{projectLabel(p)}</option>))}
          <option value="__none">No site</option>
        </Select>
        <Select value={f.status} onChange={(e) => setFilter("status", e.target.value)} className="w-auto" aria-label="Filter by status">
          <option value="">Present and absent</option>
          <option value="present">Present</option>
          <option value="absent">Absent</option>
        </Select>
        <Button variant="outline" onClick={exportCsv} disabled={rows.length === 0} className="md:ml-auto">
          <Download /> Export CSV
        </Button>
      </FilterBar>
      {badRange && <p className="mb-3 text-sm text-danger">The end date is before the start date.</p>}

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(m) => m.id}
        loading={loading}
        pageSize={20}
        onRowClick={(m) => onOpenDay(m.date)}
        empty={<EmptyState icon={<CalendarCheck />} title="No attendance marked" description={filtersActive ? "Nothing matches these filters." : "Nobody has been marked for these dates yet. Use “Mark a day” to start."} />}
        mobileCard={(m) => (
          <button type="button" onClick={() => onOpenDay(m.date)} className="flex w-full cursor-pointer items-start justify-between gap-3 px-3 py-3 text-left">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{name(m)}</p>
              <p className="truncate text-xs text-muted-foreground">
                {formatDate(m.date)} · {siteText(m, data.projectById)}
              </p>
              {m.status === "present" && (m.inTime || m.outTime) && (
                <p className="text-xs text-muted-foreground">
                  {formatTime(m.inTime)} – {formatTime(m.outTime)} · {formatHours(hoursWorked(m))}
                </p>
              )}
            </div>
            <StatusBadge mark={m} />
          </button>
        )}
      />
    </div>
  );
}

function StatusBadge({ mark }: { mark: AttendanceMark }) {
  return mark.status === "present" ? <Badge tone="success" dot>Present</Badge> : <Badge tone="danger" dot>Absent</Badge>;
}
