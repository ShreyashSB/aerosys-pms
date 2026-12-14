/**
 * Ongoing (Active) projects by end date: red when still open past the end date, yellow when ending within the
 * "ending soon" days, and recently finished projects in green below them. The budget left shows for Admin,
 * Lead and Site Lead.
 */
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Clock, FolderKanban } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress, Skeleton } from "@/components/ui/misc";
import { EmptyState } from "@/components/common/States";
import type { BudgetLeft } from "@/domain/figures";
import { DEADLINE_LABEL, type Deadline, type DeadlineKey } from "@/domain/planning";
import { formatDate, formatINRShort, formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Project } from "@/types/models";

export interface PlannedRow {
  project: Project;
  deadline: Deadline;
  progress: number;
  manager: string;
  budget: BudgetLeft | null;
}

const TONE: Record<DeadlineKey, { row: string; badge: "danger" | "warning" | "neutral" | "success"; icon: typeof Clock | null }> = {
  overdue: { row: "border-l-danger bg-danger-soft/50", badge: "danger", icon: AlertTriangle },
  soon: { row: "border-l-warning bg-warning-soft/50", badge: "warning", icon: Clock },
  on_track: { row: "border-l-transparent", badge: "neutral", icon: null },
  finished: { row: "border-l-success bg-success-soft/40", badge: "success", icon: CheckCircle2 },
};

function BudgetText({ b }: { b: BudgetLeft }) {
  if (b.budget <= 0) return <span className="text-xs text-muted-foreground">No expense budget allotted</span>;
  const over = b.left < 0;
  return (
    <span className={cn("text-xs tabular", over ? "font-medium text-danger" : "text-muted-foreground")}>
      {over ? `${formatINRShort(-b.left)} over expense budget` : `${formatINRShort(b.left)} expense budget left`} · {formatPct(b.usedPct, 0)} used
    </span>
  );
}

function Row({ r, showBudget }: { r: PlannedRow; showBudget: boolean }) {
  const t = TONE[r.deadline.key];
  const Icon = t.icon;
  return (
    <li>
      <Link
        to={`/projects/${r.project.id}`}
        className={cn("grid gap-x-4 gap-y-1.5 border-l-4 px-4 py-3 transition-colors hover:bg-muted/60 md:grid-cols-[minmax(0,1fr)_150px_170px] md:items-center", t.row)}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{r.project.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {r.project.code}
            {r.project.city ? ` · ${r.project.city}` : ""}
            {r.manager ? ` · ${r.manager}` : ""}
          </p>
          {showBudget && r.budget && <BudgetText b={r.budget} />}
        </div>
        <div className="flex items-center gap-2 md:block">
          <div className="flex items-center justify-between text-xs text-muted-foreground md:mb-1">
            <span>Progress</span>
            <span className="ml-2 font-medium text-foreground tabular">{formatPct(r.progress * 100, 0)}</span>
          </div>
          <Progress value={Math.min(100, r.progress * 100)} className="flex-1 md:flex-none" tone={r.deadline.key === "finished" ? "success" : "primary"} />
        </div>
        <div className="flex items-center justify-between gap-2 md:flex-col md:items-end md:justify-center">
          <span className="text-xs text-muted-foreground">End {formatDate(r.project.endDate)}</span>
          <Badge tone={t.badge}>
            {Icon && <Icon className="size-3" />}
            {r.deadline.label}
          </Badge>
        </div>
      </Link>
    </li>
  );
}

export function OngoingProjects({ rows, finished, soonDays, showBudget, loading }: { rows: PlannedRow[]; finished: PlannedRow[]; soonDays: number; showBudget: boolean; loading: boolean }) {
  const count = (k: DeadlineKey) => rows.filter((r) => r.deadline.key === k).length;
  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>Ongoing projects</CardTitle>
          <CardDescription>Active projects, soonest end date first. Yellow means ending within {soonDays} days.</CardDescription>
        </div>
        {!loading && (
          <div className="flex flex-wrap gap-2">
            <Badge tone="danger" dot>{count("overdue")} {DEADLINE_LABEL.overdue.toLowerCase()}</Badge>
            <Badge tone="warning" dot>{count("soon")} {DEADLINE_LABEL.soon.toLowerCase()}</Badge>
            <Badge tone="neutral" dot>{count("on_track")} {DEADLINE_LABEL.on_track.toLowerCase()}</Badge>
            <Badge tone="success" dot>{finished.length} finished</Badge>
          </div>
        )}
      </CardHeader>
      <CardContent className="px-0 pb-0">
        {loading ? (
          <div className="space-y-2 px-5 pb-5">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : rows.length === 0 && finished.length === 0 ? (
          <EmptyState icon={<FolderKanban />} title="No active projects" description="Projects show here once their status is Active." />
        ) : (
          <>
            <ul className="divide-y border-t">
              {rows.map((r) => (
                <Row key={r.project.id} r={r} showBudget={showBudget} />
              ))}
            </ul>
            {finished.length > 0 && (
              <>
                <p className="border-t bg-muted/40 px-5 py-2 text-xs font-medium text-muted-foreground">Finished in the last 6 months</p>
                <ul className="divide-y border-t">
                  {finished.map((r) => (
                    <Row key={r.project.id} r={r} showBudget={showBudget} />
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
