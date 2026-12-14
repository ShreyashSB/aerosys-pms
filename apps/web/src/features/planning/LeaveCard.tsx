/**
 * Who is on leave today, and the leave coming up in the next 30 days. Admin, Lead and HR record leave here,
 * planned ahead or on the day itself.
 */
import { useMemo, useState } from "react";
import { CalendarOff, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, Skeleton } from "@/components/ui/misc";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { useCreateLeave, useDeleteLeave } from "@/hooks/mutations";
import { WORK_TYPE_LABEL } from "@/domain/planning";
import { addDays } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import type { Employee, Leave } from "@/types/models";

const range = (l: Leave) => (l.fromDate === l.toDate ? formatDate(l.fromDate) : `${formatDate(l.fromDate)} – ${formatDate(l.toDate)}`);

function LeaveRow({ leave, employee, canManage, onRemove }: { leave: Leave; employee?: Employee; canManage: boolean; onRemove: (l: Leave) => void }) {
  const name = employee?.name ?? "Unknown";
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Avatar name={name} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {range(leave)}
          {leave.note ? ` · ${leave.note}` : ""}
        </p>
      </div>
      {employee?.workType && <Badge tone={employee.workType === "engineer" ? "info" : "neutral"}>{WORK_TYPE_LABEL[employee.workType]}</Badge>}
      {canManage && (
        <Button variant="ghost" size="icon-sm" aria-label={`Remove leave for ${name}`} onClick={() => onRemove(leave)}>
          <Trash2 />
        </Button>
      )}
    </li>
  );
}

export function LeaveCard({
  today,
  leaves,
  statusOnLeave,
  employees,
  employeeById,
  canManage,
  actorId,
  loading,
}: {
  today: string;
  /** Leave from today to 30 days ahead. */
  leaves: Leave[];
  /** People whose employee status is On leave but have no leave entered for today. */
  statusOnLeave: Employee[];
  employees: Employee[];
  employeeById: Map<string, Employee>;
  canManage: boolean;
  actorId: string;
  loading: boolean;
}) {
  const [open, setOpen] = useState(false);
  const remove = useDeleteLeave();
  const todays = leaves.filter((l) => l.fromDate <= today && l.toDate >= today);
  const upcoming = leaves.filter((l) => l.fromDate > today).sort((a, b) => a.fromDate.localeCompare(b.fromDate));
  const count = todays.length + statusOnLeave.length;
  const onRemove = (l: Leave) =>
    remove.mutate(l.id, { onSuccess: () => toast.success("Leave removed", { description: employeeById.get(l.employeeId)?.name }) });

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>On leave today</CardTitle>
          <CardDescription>{loading ? "Loading…" : count === 0 ? "Everyone is in today" : `${count} ${count === 1 ? "person" : "people"}`}</CardDescription>
        </div>
        {canManage && (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            <Plus /> Add leave
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <>
            {count === 0 ? (
              <p className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
                <CalendarOff className="size-4" /> No one is on leave today.
              </p>
            ) : (
              <ul className="divide-y">
                {todays.map((l) => (
                  <LeaveRow key={l.id} leave={l} employee={employeeById.get(l.employeeId)} canManage={canManage} onRemove={onRemove} />
                ))}
                {statusOnLeave.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 py-2.5">
                    <Avatar name={e.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{e.name}</p>
                      <p className="truncate text-xs text-muted-foreground">Status set to On leave on the Employees page</p>
                    </div>
                    {e.workType && <Badge tone={e.workType === "engineer" ? "info" : "neutral"}>{WORK_TYPE_LABEL[e.workType]}</Badge>}
                  </li>
                ))}
              </ul>
            )}
            {upcoming.length > 0 && (
              <div className="mt-3 border-t pt-3">
                <p className="text-xs font-medium text-muted-foreground">Coming up in the next 30 days</p>
                <ul className="divide-y">
                  {upcoming.map((l) => (
                    <LeaveRow key={l.id} leave={l} employee={employeeById.get(l.employeeId)} canManage={canManage} onRemove={onRemove} />
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
      {canManage && <AddLeaveDialog open={open} onOpenChange={setOpen} today={today} employees={employees} actorId={actorId} />}
    </Card>
  );
}

function AddLeaveDialog({ open, onOpenChange, today, employees, actorId }: { open: boolean; onOpenChange: (o: boolean) => void; today: string; employees: Employee[]; actorId: string }) {
  const create = useCreateLeave();
  const [employeeId, setEmployeeId] = useState("");
  const [fromDate, setFrom] = useState(today);
  const [toDate, setTo] = useState(today);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Engineers and technicians first, then everyone else, each by name.
  const people = useMemo(
    () => employees.filter((e) => e.status !== "inactive").sort((a, b) => Number(!a.workType) - Number(!b.workType) || a.name.localeCompare(b.name)),
    [employees],
  );
  const reset = () => {
    setEmployeeId("");
    setFrom(today);
    setTo(today);
    setNote("");
    setError(null);
  };
  const submit = () => {
    if (!employeeId) return setError("Pick who is on leave");
    if (!fromDate || !toDate) return setError("Pick the first and last day");
    if (toDate < fromDate) return setError("The last day must be on or after the first day");
    create.mutate(
      { input: { employeeId, fromDate, toDate, note: note.trim() }, actorId },
      {
        onSuccess: () => {
          toast.success("Leave added", { description: people.find((p) => p.id === employeeId)?.name });
          reset();
          onOpenChange(false);
        },
      },
    );
  };
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : (reset(), onOpenChange(false)))}>
      <DialogContent
        title="Add leave"
        description="Planned ahead or taken today. The person shows as on leave on these days."
        footer={
          <>
            <Button variant="outline" onClick={() => (reset(), onOpenChange(false))}>Cancel</Button>
            <Button onClick={submit} loading={create.isPending}>Save leave</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employee" htmlFor="lv-emp" required className="sm:col-span-2" error={error && !employeeId ? error : undefined}>
            <Select id="lv-emp" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">Pick a person…</option>
              {people.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                  {e.workType ? ` · ${WORK_TYPE_LABEL[e.workType]}` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="First day" htmlFor="lv-from" required>
            <Input
              id="lv-from"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFrom(e.target.value);
                if (toDate < e.target.value) setTo(e.target.value);
              }}
            />
          </Field>
          <Field label="Last day" htmlFor="lv-to" required error={error && employeeId ? error : undefined}>
            <Input id="lv-to" type="date" value={toDate} min={fromDate} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button size="sm" variant="secondary" onClick={() => (setFrom(today), setTo(today))}>Today only</Button>
            <Button size="sm" variant="secondary" onClick={() => (setFrom(addDays(today, 1)), setTo(addDays(today, 1)))}>Tomorrow</Button>
          </div>
          <Field label="Note" htmlFor="lv-note" className="sm:col-span-2" hint="Optional, e.g. planned leave or unwell">
            <Input id="lv-note" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}
