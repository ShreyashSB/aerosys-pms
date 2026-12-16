import { ApiError, clone, db, simulateLatency } from "@/api/mockDb";
import { plansOf, weeksOf } from "@/api/demoMarks";
import { parseISODate } from "@/lib/dates";
import { uid } from "@/lib/utils";
import type { ID, ISODate, ProjectPlan, ProjectPlanInput, WeekPlanEntry, WeekPlanEntryInput } from "@/types/models";

/** Future projects' planning details and the week-wise plan. Same rules as apps/api/src/planning. */
export const planningService = {
  // GET /api/project-plans
  async listProjectPlans(): Promise<ProjectPlan[]> {
    await simulateLatency(60, 160);
    return clone(plansOf(db.read()));
  },

  // PUT /api/project-plans/:projectId
  async saveProjectPlan(projectId: ID, input: ProjectPlanInput, actorId: ID): Promise<ProjectPlan> {
    await simulateLatency();
    for (const n of [input.needEngineers, input.needTechnicians, input.needInstruments]) if (!Number.isInteger(n) || n < 0) throw new ApiError("Needs must be whole numbers, 0 or more");
    return db.write((data) => {
      if (!data.projects.some((p) => p.id === projectId)) throw new ApiError("Project not found", 404);
      const plan: ProjectPlan = { ...input, comment: input.comment.trim(), projectId, updatedById: actorId, updatedAt: new Date().toISOString() };
      data.projectPlans = [...plansOf(data).filter((p) => p.projectId !== projectId), plan];
      return clone(plan);
    });
  },

  // GET /api/week-plans?from=…&to=…  (weeks starting in the range)
  async listWeeks(from: ISODate, to: ISODate): Promise<WeekPlanEntry[]> {
    await simulateLatency(60, 160);
    return clone(weeksOf(db.read()).filter((w) => w.weekStart >= from && w.weekStart <= to));
  },

  // PUT /api/week-plans/:weekStart
  async saveWeek(weekStart: ISODate, entries: WeekPlanEntryInput[], clear: ID[], actorId: ID): Promise<WeekPlanEntry[]> {
    await simulateLatency();
    if (parseISODate(weekStart).getDay() !== 1) throw new ApiError("A week starts on a Monday");
    for (const e of entries) if (!e.projectId && !e.otherSite.trim()) throw new ApiError("Pick a project site or type a place");
    return db.write((data) => {
      let store = weeksOf(data).filter((w) => !(w.weekStart === weekStart && clear.includes(w.employeeId)));
      const now = new Date().toISOString();
      for (const e of entries) {
        const clean = { ...e, otherSite: e.projectId ? "" : e.otherSite.trim(), note: e.note.trim() };
        const existing = store.find((w) => w.weekStart === weekStart && w.employeeId === e.employeeId);
        if (existing) Object.assign(existing, clean, { recordedById: actorId, updatedAt: now });
        else store = [...store, { ...clean, id: uid("wp"), weekStart, recordedById: actorId, updatedAt: now }];
      }
      data.weekPlans = store;
      return clone(store.filter((w) => w.weekStart === weekStart));
    });
  },
};
