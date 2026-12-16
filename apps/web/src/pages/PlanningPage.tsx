import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CalendarDays, CalendarRange, Hourglass } from "lucide-react";
import { useCurrentUser } from "@/auth/AuthContext";
import { can } from "@/auth/permissions";
import { useScopedData } from "@/hooks/useAppData";
import { qk, useLeaves, useProjectPlans, useWeekPlans } from "@/hooks/queries";
import { attendanceService } from "@/services";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FutureProjects } from "@/features/planning/FutureProjects";
import { WeekPlan } from "@/features/planning/WeekPlan";
import { IdleReport } from "@/features/planning/IdleReport";
import { useUrlState } from "@/hooks/useUrlState";
import { PageHeader } from "@/components/common/PageHeader";
import { ErrorState } from "@/components/common/States";
import { TeamChart, type TeamView } from "@/features/planning/TeamChart";
import { LeaveCard } from "@/features/planning/LeaveCard";
import { OngoingProjects, type PlannedRow } from "@/features/planning/OngoingProjects";
import { deadlineOf, leaveOn, monthRange, splitMonth, splitToday, weekStartOf } from "@/domain/planning";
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
  const url = useUrlState(["tab", "team", "month", "ahead", "week"] as const);
  const tab = ["future", "week", "idle"].includes(url.values.tab) ? url.values.tab : "today";
  const ahead: 3 | 6 = url.values.ahead === "6" ? 6 : 3;
  const thisWeek = weekStartOf(today);
  const week = /^\d{4}-\d{2}-\d{2}$/.test(url.values.week) ? weekStartOf(url.values.week) : thisWeek;
  const view: TeamView = url.values.team === "month" ? "month" : "today";
  const months = recentMonths(today);
  const month = months.some((m) => m.value === url.values.month) ? url.values.month : months[0]!.value;

  // Leave from the start of the month (or week) shown to about 7 months ahead: the chart, today, what's next and the
  // start dates of future projects.
  const { from: monthFrom } = monthRange(month);
  const leaveFrom = minDate(minDate(monthFrom, today), week);
  const leaveTo = addDays(today, 215);
  const leavesQ = useLeaves(leaveFrom, leaveTo);
  const leaves = leavesQ.data ?? [];

  const plansQ = useProjectPlans();
  const weeksQ = useWeekPlans(addDays(week, -7), week);
  // Where people actually were that week, from the attendance tracker, for those who may read it.
  const canMarks = can(user.role, "attendance.track");
  const weekEnd = minDate(addDays(week, 6), today);
  const marksQ = useQuery({
    queryKey: [...qk.siteAttendance, week, weekEnd],
    queryFn: () => attendanceService.list({ from: week, to: weekEnd }),
    enabled: canMarks && tab === "week" && week <= today,
  });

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
  const upcomingLeaves = leaves.filter((l) => l.toDate >= today && l.fromDate <= addDays(today, 30));

  const error = data.errorFor("projects", "employees", "assignments") ?? leavesQ.error;
  if (error) return <ErrorState error={error} onRetry={() => (data.retry(), void leavesQ.refetch())} />;

  return (
    <div>
      <PageHeader
        title="Planning"
        description="Ongoing and future projects, who is on leave, the week-wise plan, and how many engineers and technicians are working or idle."
        breadcrumbs={[{ label: "Dashboard", to: "/" }, { label: "Planning" }]}
      />
      <Tabs value={tab} onValueChange={(v) => url.update({ tab: v === "today" ? "" : v })}>
        <TabsList>
          <TabsTrigger value="today"><CalendarDays /> Today</TabsTrigger>
          <TabsTrigger value="future"><CalendarRange /> Future projects</TabsTrigger>
          <TabsTrigger value="week"><CalendarClock /> Week plan</TabsTrigger>
          <TabsTrigger value="idle"><Hourglass /> Idle report</TabsTrigger>
        </TabsList>
        <TabsContent value="today">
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
        </TabsContent>
        <TabsContent value="future">
          <FutureProjects
            projects={data.scopedProjects}
            plans={plansQ.data ?? []}
            employees={data.employees}
            employeeById={data.employeeById}
            assignments={data.assignments}
            projectById={allProjects}
            leaves={leaves}
            instruments={data.instruments}
            today={today}
            months={ahead}
            onMonthsChange={(m) => url.update({ ahead: m === 6 ? "6" : "" })}
            canManage={can(user.role, "planning.manage")}
            actorId={user.employeeId}
            loading={loadingPeople || plansQ.isLoading || data.waitingFor("instruments")}
          />
        </TabsContent>
        <TabsContent value="week">
          <WeekPlan
            weekStart={week}
            onWeekChange={(w) => url.update({ week: !w || w === thisWeek ? "" : w })}
            today={today}
            entries={weeksQ.data ?? []}
            marks={marksQ.data ?? []}
            employees={data.employees}
            projects={data.scopedProjects}
            projectById={allProjects}
            assignments={data.assignments}
            leaves={leaves}
            canManage={can(user.role, "planning.manage")}
            actorId={user.employeeId}
            loading={loadingPeople || weeksQ.isLoading}
          />
        </TabsContent>
        <TabsContent value="idle">
          <IdleReport
            month={month}
            months={months}
            onMonthChange={(m) => url.update({ month: m === months[0]!.value ? "" : m })}
            today={today}
            employees={data.employees}
            assignments={data.assignments}
            projectById={allProjects}
            leaves={leaves}
            logs={data.dailyLogs}
            settings={data.settings}
            loading={loadingPeople || data.waitingFor("dailyLogs")}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
