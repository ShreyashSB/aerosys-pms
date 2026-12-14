/**
 * Pie of the engineers and technicians who are working, on leave or idle: today (people) or for a month
 * (person-days, weekends left out). Each slice is also split by engineer and technician in the table beside it,
 * so the numbers never depend on telling colours apart.
 */
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { DAY_STATES, DAY_STATE_LABEL, splitTotal, type DayState, type Split } from "@/domain/planning";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Theme tokens, so every style and Light, Dark and Sunlight get their own tuned colour. */
export const DAY_STATE_COLOR: Record<DayState, string> = {
  working: "var(--color-primary)",
  leave: "var(--color-warning)",
  // A light grey in light themes and a dim one in dark, so it never reads like the working colour.
  idle: "color-mix(in oklab, var(--color-muted-foreground) 45%, var(--color-surface))",
};

const tooltipStyle = { borderRadius: 8, border: "1px solid var(--color-border)", background: "var(--color-surface)", color: "var(--color-foreground)", fontSize: 12 };

export type TeamView = "today" | "month";

function Toggle({ value, onChange }: { value: TeamView; onChange: (v: TeamView) => void }) {
  return (
    <div className="inline-flex shrink-0 rounded-full bg-muted p-0.5" role="group" aria-label="Period shown">
      {(["today", "month"] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={cn("cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors", value === v ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
        >
          {v === "today" ? "Today" : "Month"}
        </button>
      ))}
    </div>
  );
}

export function TeamChart({
  view,
  onViewChange,
  month,
  months,
  onMonthChange,
  split,
  workingDays,
  loading,
}: {
  view: TeamView;
  onViewChange: (v: TeamView) => void;
  month: string;
  /** yyyy-mm options, newest first, with their labels. */
  months: Array<{ value: string; label: string }>;
  onMonthChange: (m: string) => void;
  split: Split;
  /** Month view: working days counted so far. */
  workingDays: number;
  loading: boolean;
}) {
  const unit = view === "today" ? "people" : "person-days";
  const total = DAY_STATES.reduce((s, k) => s + splitTotal(split, k), 0);
  const data = DAY_STATES.map((k) => ({ key: k, name: DAY_STATE_LABEL[k], value: splitTotal(split, k) })).filter((d) => d.value > 0);
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  return (
    <Card>
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>Engineers and technicians</CardTitle>
          <CardDescription>
            {view === "today" ? "Who is working, on leave or idle today" : `Person-days over ${workingDays} working day${workingDays === 1 ? "" : "s"} (weekends off)`}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          {view === "month" && (
            <Select value={month} onChange={(e) => onMonthChange(e.target.value)} className="h-8 w-auto py-0 text-xs" aria-label="Month">
              {months.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </Select>
          )}
          <Toggle value={view} onChange={onViewChange} />
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-48 w-full" />
        ) : total === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No engineers or technicians yet. Mark people as Engineer or Technician on the Employees page.</p>
        ) : (
          <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
            <div className="relative mx-auto size-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data} dataKey="value" nameKey="name" innerRadius={56} outerRadius={86} paddingAngle={data.length > 1 ? 2 : 0} stroke="var(--color-surface)" strokeWidth={2} isAnimationActive={false}>
                    {data.map((d) => (
                      <Cell key={d.key} fill={DAY_STATE_COLOR[d.key]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${formatNumber(Number(v))} ${unit} · ${pct(Number(v))}%`, ""]} separator="" />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-semibold tabular">{formatNumber(total)}</span>
                <span className="text-xs text-muted-foreground">{unit}</span>
              </div>
            </div>
            <table className="w-full text-sm">
              <caption className="sr-only">Engineers and technicians by status</caption>
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th className="pb-2 text-left font-medium">Status</th>
                  <th className="pb-2 text-right font-medium">Engg.</th>
                  <th className="pb-2 text-right font-medium">Tech.</th>
                  <th className="pb-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {DAY_STATES.map((k) => (
                  <tr key={k} className="border-t">
                    <td className="py-2">
                      <span className="inline-flex items-center gap-2">
                        <span className="size-2.5 rounded-sm" style={{ background: DAY_STATE_COLOR[k] }} />
                        {DAY_STATE_LABEL[k]}
                      </span>
                    </td>
                    <td className="py-2 text-right tabular">{formatNumber(split[k].engineer)}</td>
                    <td className="py-2 text-right tabular">{formatNumber(split[k].technician)}</td>
                    <td className="py-2 text-right font-medium tabular">
                      {formatNumber(splitTotal(split, k))} <span className="text-xs font-normal text-muted-foreground">· {pct(splitTotal(split, k))}%</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
