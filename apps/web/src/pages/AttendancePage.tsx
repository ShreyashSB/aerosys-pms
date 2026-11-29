import { CalendarCheck, List } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlState } from "@/hooks/useUrlState";
import { todayISO } from "@/lib/dates";
import { DaySheet } from "@/features/attendance/DaySheet";
import { AttendanceRecords } from "@/features/attendance/AttendanceRecords";

/**
 * The attendance tracker: who was present or absent each day, at which site, and their in and out times.
 * Separate from the attendance in daily logs, which drives man-days and costs; nothing here changes those.
 */
export function AttendancePage() {
  const url = useUrlState(["view", "date"] as const);
  const records = useUrlState(["q", "from", "to", "employee", "site", "status"] as const);
  const view = url.values.view === "records" ? "records" : "day";
  const today = todayISO();
  const date = url.values.date && url.values.date <= today ? url.values.date : today;

  return (
    <div>
      <PageHeader
        title="Attendance tracker"
        description="Mark who was present or absent, the site they worked at and their in and out times, for today or any earlier day."
        breadcrumbs={[{ label: "Dashboard", to: "/" }, { label: "Attendance tracker" }]}
      />
      <Tabs value={view} onValueChange={(v) => url.update({ view: v === "records" ? "records" : "" })}>
        <TabsList>
          <TabsTrigger value="day">
            <CalendarCheck /> Mark a day
          </TabsTrigger>
          <TabsTrigger value="records">
            <List /> Records
          </TabsTrigger>
        </TabsList>
        <TabsContent value="day">
          <DaySheet date={date} onDateChange={(d) => url.update({ date: d === today ? "" : d })} />
        </TabsContent>
        <TabsContent value="records">
          <AttendanceRecords
            filters={records.values}
            setFilter={records.set}
            resetFilters={records.reset}
            filtersActive={records.active}
            onOpenDay={(d) => url.update({ view: "", date: d === today ? "" : d })}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
