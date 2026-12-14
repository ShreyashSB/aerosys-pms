import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { buildIndex, summarisePortfolio, type ProjectPerformance } from "@/domain/performance";
import type { Health } from "@/domain/health";
import { generateInsights } from "@/domain/insights";
import { DEFAULT_SETTINGS } from "@/domain/assumptions";
import { computeFigures, projectSeries, shapeSeries, type Figures, type SeriesPoint } from "@/domain/figures";
import { can, financeLevel, scopeProjects } from "@/auth/permissions";
import { useAuth } from "@/auth/AuthContext";
import { http, USE_API } from "@/api/http";
import { todayISO } from "@/lib/dates";
import { qk } from "./queries";
import type { Project } from "@/types/models";
import {
  useAssignments,
  useBills,
  useBoqExecutions,
  useBoqItems,
  useDailyLogs,
  useDeployments,
  useDocuments,
  useEmployees,
  useExpenses,
  useInstruments,
  useProjectCosts,
  useProjects,
  useReviews,
  useSettings,
} from "./queries";

/**
 * Joins the independent resources and derives performance for every project
 * through the central engine (src/domain). Components read from here instead
 * of stitching relationships or re-implementing formulas themselves, so every
 * screen shows the same numbers.
 */
export function useAppData() {
  const projects = useProjects();
  const employees = useEmployees();
  const assignments = useAssignments();
  const expenses = useExpenses();
  const instruments = useInstruments();
  const deployments = useDeployments();
  const projectCosts = useProjectCosts();
  const settingsQ = useSettings();
  const boqItems = useBoqItems();
  const boqExecutions = useBoqExecutions();
  const dailyLogs = useDailyLogs();
  const documents = useDocuments();
  const reviews = useReviews();
  const bills = useBills();
  const { user } = useAuth();
  // With the live API, figures are worked out on the server and arrive already cut to the role.
  const figuresQ = useQuery({ queryKey: [...qk.figures, user?.id], queryFn: () => http.get<Figures>("/api/figures"), enabled: USE_API && !!user });

  const byName = { projects, employees, assignments, expenses, instruments, deployments, projectCosts, settings: settingsQ, boqItems, boqExecutions, dailyLogs, documents, reviews, bills };
  const all = [...Object.values(byName), ...(USE_API ? [figuresQ] : [])];
  const isLoading = all.some((q) => q.isLoading);
  // Pages that only show a few lists wait for just those (via waitingFor) instead of all 14, so e.g. Expenses
  // appears as soon as expenses, projects, employees and assignments arrive.
  const loadingKey = all.map((q) => (q.isLoading ? 1 : 0)).join("");
  const waitingFor = useMemo(() => {
    const loading = new Set(Object.entries(byName).filter(([, q]) => q.isLoading).map(([k]) => k as Resource));
    // Screens read a project's figures with it, so a project counts as loading until its figures arrive.
    if (USE_API && figuresQ.isLoading) loading.add("projects");
    return (...resources: Resource[]) => resources.some((r) => loading.has(r));
  }, [loadingKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const error = all.find((q) => q.error)?.error ?? null;
  // Like waitingFor: a page shows an error only when a list it actually uses failed, and can retry just the failed ones.
  const errorKey = all.map((q) => (q.error ? 1 : 0)).join("");
  const { errorFor, retry } = useMemo(() => {
    const failed = [...Object.entries(byName), ...(USE_API ? [["projects", figuresQ] as const] : [])].filter(([, q]) => q.error);
    return {
      errorFor: (...resources: Resource[]) => failed.find(([k]) => resources.includes(k as Resource))?.[1].error ?? null,
      retry: () => failed.forEach(([, q]) => void q.refetch()),
    };
  }, [errorKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const inputs = [
    projects.data, employees.data, assignments.data, expenses.data, instruments.data, deployments.data,
    projectCosts.data, settingsQ.data, boqItems.data, boqExecutions.data, dailyLogs.data, documents.data, reviews.data, bills.data,
    figuresQ.data, user?.role,
  ];
  // Shared across every component that calls this hook: the performance engine runs once per data change, not once
  // per page or widget that mounts (which made every page switch redo the whole portfolio calculation).
  const derived = useMemo(() => sharedDerived(inputs, () => {
    const p = projects.data ?? [];
    const e = employees.data ?? [];
    // Defaults fill any setting an older server doesn't send yet.
    const settings = { ...DEFAULT_SETTINGS, ...settingsQ.data };
    const index = buildIndex({
      projects: p,
      employees: e,
      expenses: expenses.data ?? [],
      instruments: instruments.data ?? [],
      projectInstruments: deployments.data ?? [],
      projectCosts: projectCosts.data ?? [],
      bills: bills.data ?? [],
      boqItems: boqItems.data ?? [],
      boqExecutions: boqExecutions.data ?? [],
      dailyLogs: dailyLogs.data ?? [],
    });
    // Offline demo: the browser holds every record, so it works the figures out itself and cuts them the same way.
    const figures: Figures | null = USE_API
      ? (figuresQ.data ?? null)
      : user
        ? computeFigures(p, index, settings, { level: financeLevel(user.role), shares: can(user.role, "manpower.share"), today: todayISO(), budgets: can(user.role, "budget.view") })
        : null;
    const perf = new Map<string, ProjectPerformance>(Object.entries(figures?.perf ?? {}));
    const health = new Map<string, Health>(Object.entries(figures?.health ?? {}));
    // Until the server's figures arrive (first load, or a project just added), stand in with what this browser can work
    // out, cut to the same level, so every project always has figures. The server's numbers replace them a moment later.
    const missing = user ? p.filter((x) => !perf.has(x.id)) : [];
    if (user && missing.length > 0) {
      const local = computeFigures(missing, index, settings, { level: financeLevel(user.role), shares: false, today: todayISO() });
      for (const [id, f] of Object.entries(local.perf)) perf.set(id, f);
      for (const [id, h] of Object.entries(local.health)) health.set(id, h);
    }
    return {
      projects: p,
      employees: e,
      assignments: assignments.data ?? [],
      expenses: expenses.data ?? [],
      instruments: instruments.data ?? [],
      deployments: deployments.data ?? [],
      projectCosts: projectCosts.data ?? [],
      boqItems: boqItems.data ?? [],
      boqExecutions: boqExecutions.data ?? [],
      dailyLogs: dailyLogs.data ?? [],
      documents: documents.data ?? [],
      reviews: reviews.data ?? [],
      bills: bills.data ?? [],
      settings,
      index,
      perf,
      health,
      /** Portfolio money in and out by week (Admin and Lead). */
      weekly: figures?.weekly ?? [],
      /** Each project's share of the portfolio's manpower cost, cost and revenue, in % (HR and Admin). */
      shares: figures?.shares ?? null,
      /** Budget left per project (Admin, Lead, Site Lead). */
      budgets: new Map(Object.entries(figures?.budgets ?? {})),
      employeeById: new Map(e.map((x) => [x.id, x])),
      projectById: new Map(p.map((x) => [x.id, x])),
      instrumentById: new Map((instruments.data ?? []).map((x) => [x.id, x])),
    };
  }), inputs); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => ({ ...derived, isLoading, waitingFor, error, errorFor, retry }), [derived, isLoading, waitingFor, error, errorFor, retry]);
}

export type Resource =
  | "projects" | "employees" | "assignments" | "expenses" | "instruments" | "deployments" | "projectCosts"
  | "settings" | "boqItems" | "boqExecutions" | "dailyLogs" | "documents" | "reviews" | "bills";

/** One-entry cache: returns the last result while every input is the same object as last time. */
function oneEntryCache<T>() {
  let lastInputs: unknown[] | null = null;
  let lastValue: T;
  return (inputs: unknown[], compute: () => T): T => {
    if (lastInputs && lastInputs.length === inputs.length && lastInputs.every((v, i) => v === inputs[i])) return lastValue;
    lastValue = compute();
    lastInputs = inputs;
    return lastValue;
  };
}
const sharedDerived = oneEntryCache<Record<string, unknown>>() as <T>(inputs: unknown[], compute: () => T) => T;
const sharedScoped = oneEntryCache<unknown>() as <T>(inputs: unknown[], compute: () => T) => T;

export type AppData = ReturnType<typeof useAppData>;

/** Projects visible to the signed-in user (row-level scoping) + portfolio summary & insights. */
export function useScopedData() {
  const data = useAppData();
  const { user } = useAuth();
  // Shared like useAppData: scoping, the portfolio summary and insights are computed once per data or user change.
  return useMemo(() => sharedScoped([data, user], () => {
    const projects = user ? scopeProjects(user, data.projects, data.assignments) : [];
    const ids = new Set(projects.map((p) => p.id));
    // The same rules as the API: without expense.viewAll, your own expenses and (Site Leads) those on your sites.
    const siteLead = !!user && !can(user.role, "project.viewAll");
    const expenses = user ? data.expenses.filter((e) => can(user.role, "expense.viewAll") || e.employeeId === user.employeeId || (siteLead && ids.has(e.projectId))) : [];
    const instruments = user ? data.instruments.filter((i) => can(user.role, "instrument.viewAll") || i.assignedEngineerId === user.employeeId) : [];
    return {
      ...data,
      scopedProjects: projects,
      scopedProjectIds: ids,
      scopedExpenses: expenses,
      scopedInstruments: instruments,
      portfolio: summarisePortfolio(projects, data.perf),
      insights: generateInsights(projects, data.perf, data.settings, !!user && can(user.role, "finance.view")),
    };
  }), [data, user]);
}

/** A project's weekly trend points, cut to the role like every other figure. */
export function useProjectSeries(project: Project): { series: SeriesPoint[]; isLoading: boolean } {
  const data = useAppData();
  const { user } = useAuth();
  const q = useQuery({
    queryKey: [...qk.figures, "series", project.id, user?.id],
    queryFn: () => http.get<SeriesPoint[]>(`/api/projects/${project.id}/series`),
    enabled: USE_API && !!user,
  });
  const local = useMemo(
    () => (USE_API || !user ? [] : shapeSeries(projectSeries(project, data.index, data.settings, todayISO()), financeLevel(user.role))),
    [project, data.index, data.settings, user],
  );
  return USE_API ? { series: q.data ?? [], isLoading: q.isLoading } : { series: local, isLoading: false };
}
