/**
 * Idle report for a month: for each engineer and technician, the weekdays they worked, were on leave or were idle
 * (on no project team), and the idle man-days recorded in daily logs on site. Exported as CSV.
 */
import { useMemo } from "react";
import { Download } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { DataTable, type Column } from "@/components/common/DataTable";
import { idleReport, WORK_TYPE_LABEL, type IdleRow } from "@/domain/planning";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatNumber } from "@/lib/format";
import type { AppSettings, DailyLog, Employee, Leave, Project, ProjectAssignment } from "@/types/models";

export function IdleReport({
  month,
  months,
  onMonthChange,
  today,
  employees,
  assignments,
  projectById,
  leaves,
  logs,
  settings,
  loading,
}: {
  month: string;
  months: Array<{ value: string; label: string }>;
  onMonthChange: (m: string) => void;
  today: string;
  employees: Employee[];
  assignments: ProjectAssignment[];
  projectById: Map<string, Project>;
  leaves: Leave[];
  logs: DailyLog[];
  settings: AppSettings;
  loading: boolean;
}) {
  const { rows, days } = useMemo(
    () => idleReport(employees, month, today, assignments, projectById, leaves, logs, settings),
    [employees, month, today, assignments, projectById, leaves, logs, settings],
  );
  const total = (k: "idle" | "idleManDays") => rows.reduce((s, r) => s + r[k], 0);
  const idleMen = rows.filter((r) => r.idle > 0).length;
  const label = months.find((m) => m.value === month)?.label ?? month;

  const columns: Column<IdleRow>[] = [
    { key: "name", header: "Name", sortValue: (r) => r.employee.name, cell: (r) => <span className="font-medium">{r.employee.name}</span> },
    { key: "type", header: "Engg. / Tech.", sortValue: (r) => r.employee.workType ?? "", cell: (r) => (r.employee.workType ? <Badge tone={r.employee.workType === "engineer" ? "info" : "neutral"}>{WORK_TYPE_LABEL[r.employee.workType]}</Badge> : null) },
    { key: "working", header: "Working days", align: "right", sortValue: (r) => r.working, cell: (r) => <span className="tabular">{r.working}</span> },
    { key: "leave", header: "Leave days", align: "right", hideOnMobile: true, sortValue: (r) => r.leave, cell: (r) => <span className="tabular">{r.leave}</span> },
    {
      key: "idle",
      header: "Idle days",
      align: "right",
      sortValue: (r) => r.idle,
      cell: (r) => <span className={r.idle > 0 ? "font-medium text-warning tabular" : "tabular"}>{r.idle}</span>,
    },
    { key: "idleMd", header: "Idle man-days on site", align: "right", sortValue: (r) => r.idleManDays, cell: (r) => <span className="tabular">{formatNumber(r.idleManDays, 1)}</span> },
  ];

  const exportCsv = () =>
    downloadCsv(`aerosys-idle-report-${month}`, toCsv(rows, [
      { header: "Name", value: (r) => r.employee.name },
      { header: "Employee ID", value: (r) => r.employee.code },
      { header: "Engineer / Technician", value: (r) => (r.employee.workType ? WORK_TYPE_LABEL[r.employee.workType] : "") },
      { header: "Working days", value: (r) => r.working },
      { header: "Leave days", value: (r) => r.leave },
      { header: "Idle days", value: (r) => r.idle },
      { header: "Idle man-days on site (daily logs)", value: (r) => Math.round(r.idleManDays * 10) / 10 },
    ]));

  return (
    <div className="space-y-4">
    <Card className="overflow-hidden">
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>Idle report</CardTitle>
          <CardDescription>
            {label}: {days} working day{days === 1 ? "" : "s"} so far (weekends off). Idle days: on no project team and not on leave. Idle man-days on site: from daily logs.
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Select value={month} onChange={(e) => onMonthChange(e.target.value)} className="h-8 w-auto py-0 text-xs" aria-label="Month">
            {months.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </Select>
          <Button size="sm" variant="outline" onClick={exportCsv} disabled={loading}><Download /> Export CSV</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg bg-muted px-3 py-2"><p className="text-xs text-muted-foreground">Idle days</p><p className="text-lg font-semibold tabular">{formatNumber(total("idle"))}</p></div>
            <div className="rounded-lg bg-muted px-3 py-2"><p className="text-xs text-muted-foreground">People with idle days</p><p className="text-lg font-semibold tabular">{idleMen} of {rows.length}</p></div>
            <div className="rounded-lg bg-muted px-3 py-2"><p className="text-xs text-muted-foreground">Idle man-days on site</p><p className="text-lg font-semibold tabular">{formatNumber(total("idleManDays"), 1)}</p></div>
          </div>
        )}
      </CardContent>
    </Card>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.employee.id}
        loading={loading}
        pageSize={15}
        initialSort={{ key: "idle", dir: "desc" }}
        mobileCard={(r) => (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{r.employee.name}</p>
              <p className="text-xs text-muted-foreground">{r.working} working · {r.leave} leave · {formatNumber(r.idleManDays, 1)} idle MD on site</p>
            </div>
            <Badge tone={r.idle > 0 ? "warning" : "success"}>{r.idle} idle day{r.idle === 1 ? "" : "s"}</Badge>
          </div>
        )}
      />
    </div>
  );
}
