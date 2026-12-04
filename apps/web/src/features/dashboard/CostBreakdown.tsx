import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { CostHeads } from "@/domain/performance";
import { formatINR, formatINRShort, formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Ribbon, SEQUENTIAL } from "@/components/charts/Ribbon";

export type CostHead = Exclude<keyof CostHeads, "total">;

export const COST_HEADS: Array<{ key: CostHead; label: string; hint: string }> = [
  { key: "wages", label: "Wages", hint: "Man-days × daily cost" },
  { key: "expenses", label: "Expenses", hint: "Site expenses recorded by Accounts" },
  { key: "instruments", label: "Instrument charges", hint: "Usage charge on deployments" },
  { key: "operational", label: "Operation cost", hint: "% of work order value (Settings), in full from the start" },
  { key: "bills", label: "Vendor bills", hint: "Entered by Accounts" },
  { key: "other", label: "Other direct costs", hint: "Hire, sub-contract…" },
  { key: "da", label: "Daily allowance (DA)", hint: "Days worked away from base city × DA per day" },
  { key: "allowances", label: "Incentives & allowances", hint: "Incentive, accommodation, travel, electricity" },
  { key: "misc", label: "Miscellaneous", hint: "% of work order value, in full from the start" },
];

/** Heads shown only once something has been charged to them. */
const OPTIONAL_HEADS: CostHead[] = ["other", "bills", "da", "allowances", "misc"];

/**
 * "What are we spending money on?" – bar per cost head (one hue: magnitude)
 * with the exact numeric table alongside. Hover links bar and row; clicking
 * opens the detail/calculation for that head.
 */
export function CostBreakdown({
  costs,
  onSelect,
  budget,
  exact,
}: {
  costs: CostHeads;
  onSelect?: (head: CostHead) => void;
  budget?: number;
  /** Full rupees (₹5,92,800) instead of lakhs (₹5.93 L), for pages like Costs whose other tables use full rupees. */
  exact?: boolean;
}) {
  const fmt = exact ? formatINR : formatINRShort;
  const [hover, setHover] = useState<CostHead | null>(null);
  const heads = COST_HEADS.filter((h) => !OPTIONAL_HEADS.includes(h.key) || costs[h.key] > 0);
  const max = Math.max(1, ...heads.map((h) => costs[h.key]));
  const total = costs.total || 1;
  // Each head is coloured by its fixed position in COST_HEADS, so a head keeps its colour across projects.
  const colorOf = (key: CostHead) => SEQUENTIAL[COST_HEADS.findIndex((h) => h.key === key)] ?? SEQUENTIAL[SEQUENTIAL.length - 1];

  return (
    <div>
      <div className="mb-3">
        <Ribbon parts={heads.map((h) => ({ key: h.key, label: h.label, value: costs[h.key], color: colorOf(h.key) }))} hover={hover} onHover={(k) => setHover(k as CostHead | null)} />
      </div>
      <table className="w-full text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b">
            <th className="py-2 text-left font-medium">Cost head</th>
            <th className="hidden w-[38%] py-2 text-left font-medium sm:table-cell">
              <span className="sr-only">Chart</span>
            </th>
            <th className="py-2 text-right font-medium">Amount</th>
            <th className="w-16 py-2 text-right font-medium">Share</th>
            {onSelect && <th className="w-6" />}
          </tr>
        </thead>
        <tbody>
          {heads.map((h) => {
            const v = costs[h.key];
            return (
              <tr
                key={h.key}
                onMouseEnter={() => setHover(h.key)}
                onMouseLeave={() => setHover(null)}
                onClick={onSelect ? () => onSelect(h.key) : undefined}
                className={cn("border-b last:border-0 transition-colors", onSelect && "cursor-pointer", hover === h.key && "bg-muted/60")}
                title={`${h.label}: ${formatINR(v)} (${formatPct((v / total) * 100)} of cost to date)`}
              >
                <td className="py-2.5 pr-3">
                  <p className="flex items-center gap-2 font-medium">
                    <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colorOf(h.key) }} />
                    {h.label}
                  </p>
                  <p className="hidden text-xs text-muted-foreground md:block">{h.hint}</p>
                </td>
                <td className="hidden py-2.5 pr-4 sm:table-cell">
                  <div className="h-2.5 w-full rounded-full bg-muted">
                    <div
                      className={cn("h-full rounded-full transition-opacity", hover && hover !== h.key ? "opacity-40" : "opacity-100")}
                      style={{ width: `${(v / max) * 100}%`, background: colorOf(h.key) }}
                    />
                  </div>
                </td>
                <td className="whitespace-nowrap py-2.5 text-right font-medium tabular">
                  <span title={formatINR(v)}>{fmt(v)}</span>
                </td>
                <td className="py-2.5 text-right text-xs text-muted-foreground tabular">{formatPct((v / total) * 100)}</td>
                {onSelect && (
                  <td className="py-2.5 text-right">
                    <ChevronRight className="ml-auto size-4 text-muted-foreground" />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 font-semibold">
            <td className="py-2.5">Total cost to date</td>
            <td className="hidden sm:table-cell" />
            <td className="whitespace-nowrap py-2.5 text-right tabular" title={formatINR(costs.total)}>{fmt(costs.total)}</td>
            <td className="py-2.5 text-right text-xs tabular">100%</td>
            {onSelect && <td />}
          </tr>
          {budget !== undefined && budget > 0 && (
            <tr className="text-xs text-muted-foreground">
              <td className="pb-1">Budgeted total cost</td>
              <td className="hidden sm:table-cell" />
              <td className="whitespace-nowrap pb-1 text-right tabular" title={formatINR(budget)}>{fmt(budget)}</td>
              <td className="pb-1 text-right tabular">{formatPct((costs.total / budget) * 100, 0)} used</td>
              {onSelect && <td />}
            </tr>
          )}
        </tfoot>
      </table>
    </div>
  );
}
