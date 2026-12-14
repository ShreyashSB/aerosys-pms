import { ApiError, clone, db, simulateLatency } from "@/api/mockDb";
import { leavesOf } from "@/api/demoMarks";
import { uid } from "@/lib/utils";
import type { ID, ISODate, Leave, LeaveInput } from "@/types/models";

/** Leave for the planning page: who is off, planned ahead or on the day. Same rules as apps/api/src/leaves. */
export const leaveService = {
  // GET /api/leaves?from=…&to=…  (leave that overlaps the range)
  async list(from: ISODate, to: ISODate): Promise<Leave[]> {
    await simulateLatency(60, 160);
    return clone(leavesOf(db.read()).filter((l) => l.fromDate <= to && l.toDate >= from).sort((a, b) => a.fromDate.localeCompare(b.fromDate)));
  },

  // POST /api/leaves — `recordedById` comes from the sign-in on the server.
  async create(input: LeaveInput, recordedById: ID): Promise<Leave> {
    await simulateLatency();
    if (!input.fromDate || !input.toDate) throw new ApiError("Pick the first and last day");
    if (input.toDate < input.fromDate) throw new ApiError("The last day must be on or after the first day");
    return db.write((data) => {
      if (!data.employees.some((e) => e.id === input.employeeId)) throw new ApiError("Employee not found", 404);
      const leave: Leave = { ...input, note: input.note.trim(), id: uid("lv"), recordedById, createdAt: new Date().toISOString() };
      data.leaves = [...leavesOf(data), leave];
      return clone(leave);
    });
  },

  // DELETE /api/leaves/:id
  async remove(id: ID): Promise<void> {
    await simulateLatency();
    db.write((data) => {
      const list = leavesOf(data);
      if (!list.some((l) => l.id === id)) throw new ApiError("Leave not found", 404);
      data.leaves = list.filter((l) => l.id !== id);
    });
  },
};
