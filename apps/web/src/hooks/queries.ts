import { useQuery } from "@tanstack/react-query";
import {
  assignmentService,
  employeeService,
  expenseService,
  instrumentService,
  notificationService,
  projectCostService,
  boqService,
  dailyLogService,
  documentService,
  projectService,
  settingsService,
  reviewService,
  billService,
  attendanceService,
  leaveService,
  planningService,
} from "@/services";
import type { AttendanceQuery, User } from "@/types/models";

/** Central list of query keys – mutations invalidate by these. */
export const qk = {
  projects: ["projects"] as const,
  employees: ["employees"] as const,
  users: ["users"] as const,
  assignments: ["assignments"] as const,
  expenses: ["expenses"] as const,
  instruments: ["instruments"] as const,
  deployments: ["deployments"] as const,
  projectCosts: ["projectCosts"] as const,
  settings: ["settings"] as const,
  boqItems: ["boqItems"] as const,
  boqExecutions: ["boqExecutions"] as const,
  dailyLogs: ["dailyLogs"] as const,
  documents: ["documents"] as const,
  reviews: ["reviews"] as const,
  bills: ["bills"] as const,
  lookups: ["lookups"] as const,
  siteAttendance: ["siteAttendance"] as const,
  leaves: ["leaves"] as const,
  projectPlans: ["projectPlans"] as const,
  weekPlans: ["weekPlans"] as const,
  figures: ["figures"] as const,
  notifications: (userId?: string) => ["notifications", userId] as const,
};

export const useProjects = () => useQuery({ queryKey: qk.projects, queryFn: projectService.list });
export const useEmployees = () => useQuery({ queryKey: qk.employees, queryFn: employeeService.list });
export const useUsers = () => useQuery({ queryKey: qk.users, queryFn: employeeService.listUsers });
export const useAssignments = () => useQuery({ queryKey: qk.assignments, queryFn: assignmentService.list });
export const useExpenses = () => useQuery({ queryKey: qk.expenses, queryFn: expenseService.list });
export const useInstruments = () => useQuery({ queryKey: qk.instruments, queryFn: instrumentService.list });
export const useDeployments = () => useQuery({ queryKey: qk.deployments, queryFn: instrumentService.listDeployments });
export const useProjectCosts = () => useQuery({ queryKey: qk.projectCosts, queryFn: projectCostService.list });
export const useBoqItems = () => useQuery({ queryKey: qk.boqItems, queryFn: boqService.listItems });
export const useBoqExecutions = () => useQuery({ queryKey: qk.boqExecutions, queryFn: boqService.listExecutions });
export const useDailyLogs = () => useQuery({ queryKey: qk.dailyLogs, queryFn: dailyLogService.list });
export const useDocuments = () => useQuery({ queryKey: qk.documents, queryFn: documentService.list });
export const useReviews = () => useQuery({ queryKey: qk.reviews, queryFn: reviewService.list });
export const useBills = () => useQuery({ queryKey: qk.bills, queryFn: billService.list });
export const useLookups = () => useQuery({ queryKey: qk.lookups, queryFn: projectService.lookups });
export const useSettings = () => useQuery({ queryKey: qk.settings, queryFn: settingsService.get });

/** Attendance tracker marks for a date range. Not part of useAppData: only the tracker page reads them. */
export const useAttendanceMarks = (q: AttendanceQuery) =>
  useQuery({ queryKey: [...qk.siteAttendance, q.from, q.to], queryFn: () => attendanceService.list(q), placeholderData: (prev) => prev });

/** Leave overlapping a date range. Not part of useAppData: only the planning page reads it. */
export const useLeaves = (from: string, to: string) =>
  useQuery({ queryKey: [...qk.leaves, from, to], queryFn: () => leaveService.list(from, to), placeholderData: (prev) => prev });

/** Planning details of future projects (planning page only). */
export const useProjectPlans = () => useQuery({ queryKey: qk.projectPlans, queryFn: planningService.listProjectPlans });
/** Week-wise plan for weeks starting in a range (planning page only). */
export const useWeekPlans = (from: string, to: string) =>
  useQuery({ queryKey: [...qk.weekPlans, from, to], queryFn: () => planningService.listWeeks(from, to), placeholderData: (prev) => prev });

export const useNotifications = (user: User | null) =>
  useQuery({
    queryKey: qk.notifications(user?.id),
    queryFn: () => notificationService.listForUser(user!),
    enabled: !!user,
    refetchInterval: 30_000,
  });
