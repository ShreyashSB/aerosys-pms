import { useMemo } from "react";
import { useCurrentUser } from "@/auth/AuthContext";
import { can } from "@/auth/permissions";
import { useScopedData } from "@/hooks/useAppData";
import { useLeaves } from "@/hooks/queries";
import { useUrlState } from "@/hooks/useUrlState";
import { PageHeader } from "@/components/common/PageHeader";
import { ErrorState } from "@/components/common/States";
import { TeamChart, type TeamView } from "@/features/planning/TeamChart";
import { LeaveCard } from "@/features/planning/LeaveCard";
import { OngoingProjects, type PlannedRow } from "@/features/planning/OngoingProjects";
import { deadlineOf, leaveOn, monthRange, splitMonth, splitToday } from "@/domain/planning";
import { addDays, minDate, todayISO } from "@/lib/dates";
import type { Project } from "@/types/models";

const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });

/** This month and the five before it, newest first. */
function recentMonths(today: string) {
  const [y, m] = today.split("-").map(Number) as [number, number];
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(y, m - 1 - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { value, label: monthLabel.format(d) };
  });
}

/**
 * The planning page, for everyone: ongoing projects coloured by end date, who is on leave, and how many
 * engineers and technicians are working, on leave or idle. A Site Lead sees their own projects and people.
 */
export function PlanningPage() {
  const { user } = useCurrentUser();
  const data = useScopedData();
  const today = todayISO();
  const url = useUrlState(["team", "month"] as const);
  const view: TeamView = url.values.team === "month" ? "month" : "today";
  const months = recentMonths(today);
  const month = months.some((m) => m.value === url.values.month) ? url.values.month : months[0]!.value;

  // Leave from the start of the month shown (or today) to 30 days ahead: enough for the chart, today and what's next.
  const { from: monthFrom } = monthRange(month);
  const leaveFrom = minDate(monthFrom, today);
  const leaveTo = addDays(today, 30);
  const leavesQ = useLeaves(leaveFrom, leaveTo);
  const leaves = leavesQ.data ?? [];

  const loadingPeople = data.waitingFor("employees", "assignments", "projects") || leavesQ.isLoading;
  const loadingProjects = data.waitingFor("projects", "employees");
  const soonDays = data.settings.deadlineAlertDays;
  const showBudget = can(user.role, "budget.view");

  const allProjects = useMemo(() => new Map<string, Project>(data.projects.map((p) => [p.id, p])), [data.projects]);

  const today_ = useMemo(() => splitToday(data.employees, today, data.assignments, allProjects, leaves), [data.employees, data.assignments, allProjects, leaves, today]);
  const monthly = useMemo(
    () => (view === "month" ? splitMonth(data.employees, month, today, data.assignments, allProjects, leaves) : null),
    [view, data.employees, data.assignments, allProjects, leaves, month, today],
  );

  const { rows, finished } = useMemo(() => {
    const toRow = (p: Project): PlannedRow => ({
      project: p,
      deadline: deadlineOf(p, today, soonDays),
      progress: data.perf.get(p.id)?.progress ?? 0,
      manager: data.employeeById.get(p.managerId)?.name ?? "",
      budget: data.budgets.get(p.id) ?? null,
    });
    const active = data.scopedProjects.filter((p) => p.status === "active").map(toRow).sort((a, b) => a.project.endDate.localeCompare(b.project.endDate));
    const done = data.scopedProjects
      .filter((p) => p.status === "completed" && p.endDate >= addDays(today, -183))
      .map(toRow)
      .sort((a, b) => b.project.endDate.localeCompare(a.project.endDate));
    return { rows: active, finished: done };
  }, [data.scopedProjects, data.perf, data.employeeById, data.budgets, soonDays, today]);

  // Leave entered for today wins; the employee status "On leave" also counts, for people with no leave entered.
  const statusOnLeave = data.employees.filter((e) => e.status === "on_leave" && !leaveOn(e.id, today, leaves));
  const upcomingLeaves = leaves.filter((l) => l.toDate >= today);

  const error = data.errorFor("projects", "employees", "assignments") ?? leavesQ.error;
  if (error) return <ErrorState error={error} onRetry={() => (data.retry(), void leavesQ.refetch())} />;

  return (
    <div>
      <PageHeader
        title="Planning"
        description="Ongoing projects by end date, who is on leave, and how many engineers and technicians are working or idle."
        breadcrumbs={[{ label: "Dashboard", to: "/" }, { label: "Planning" }]}
      />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <TeamChart
            view={view}
            onViewChange={(v) => url.update({ team: v === "month" ? "month" : "" })}
            month={month}
            months={months}
            onMonthChange={(m) => url.update({ month: m === months[0]!.value ? "" : m })}
            split={monthly?.split ?? today_.split}
            workingDays={monthly?.days ?? 0}
            loading={loadingPeople}
          />
        </div>
        <div className="lg:col-span-2">
          <LeaveCard
            today={today}
            leaves={upcomingLeaves}
            statusOnLeave={statusOnLeave}
            employees={data.employees}
            employeeById={data.employeeById}
            canManage={can(user.role, "leave.manage")}
            actorId={user.employeeId}
            loading={loadingPeople}
          />
        </div>
        <div className="lg:col-span-5">
          <OngoingProjects rows={rows} finished={finished} soonDays={soonDays} showBudget={showBudget} loading={loadingProjects} />
        </div>
      </div>
    </div>
  );
}
