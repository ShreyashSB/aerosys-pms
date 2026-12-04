import { useState } from "react";
import { toast } from "sonner";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSetEmployeeBaseLocation } from "@/hooks/mutations";
import { baseSuggestion } from "@/domain/baseLocation";
import type { Employee } from "@/types/models";

/**
 * Lists employees whose base location is still the old free text, so someone can confirm or pick their city.
 * A suggested city is used for DA until then; with no suggestion, no DA is counted for them.
 */
export function BaseCityCheck({ employees, onPick }: { employees: Employee[]; onPick: (e: Employee) => void }) {
  const setBase = useSetEmployeeBaseLocation();
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const rows = employees.filter((e) => !e.baseCity).map((e) => ({ e, guess: baseSuggestion(e) }));
  if (!rows.length) return null;
  const suggested = rows.filter((r) => r.guess);
  const shown = showAll ? rows : rows.slice(0, 4);

  const confirm = (e: Employee, g: NonNullable<ReturnType<typeof baseSuggestion>>) =>
    setBase.mutateAsync({ id: e.id, base: { baseCountry: g.country, baseState: g.state, baseCity: g.city } });
  const confirmAll = async () => {
    setBusy(true);
    let done = 0;
    for (const r of suggested) {
      try {
        await confirm(r.e, r.guess!);
        done++;
      } catch {
        /* the mutation shows its own error */
      }
    }
    setBusy(false);
    if (done) toast.success(`Base city confirmed for ${done} ${done === 1 ? "employee" : "employees"}`);
  };

  return (
    <section className="mb-6 rounded-lg border border-warning/30 bg-warning-soft p-4 text-sm" aria-labelledby="base-check-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="base-check-title" className="flex items-center gap-1.5 font-semibold text-warning">
            <MapPin className="size-4" /> {rows.length} {rows.length === 1 ? "employee needs" : "employees need"} a base city
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Their base location was typed in by hand. Until it's confirmed, DA uses the suggested city, and no DA is counted where there is no suggestion.
          </p>
        </div>
        {suggested.length > 1 && (
          <Button size="sm" onClick={confirmAll} loading={busy}>
            Confirm all {suggested.length} suggestions
          </Button>
        )}
      </div>
      <ul className="mt-3 divide-y divide-warning/20">
        {shown.map(({ e, guess }) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <p className="font-medium">{e.name}</p>
              <p className="text-xs text-muted-foreground">
                Typed “{e.baseLocation || "nothing"}” ·{" "}
                {guess ? (
                  <>
                    suggested <span className="font-medium text-foreground">{guess.city}, {guess.state}</span>
                  </>
                ) : (
                  <span className="text-warning">no city found</span>
                )}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              {guess && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => confirm(e, guess).then(() => toast.success("Base city confirmed", { description: `${e.name}: ${guess.city}` }))}
                >
                  Confirm
                </Button>
              )}
              <Button size="sm" variant={guess ? "ghost" : "outline"} disabled={busy} onClick={() => onPick(e)}>
                {guess ? "Pick another" : "Pick city"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {rows.length > shown.length && (
        <button className="mt-1 cursor-pointer text-xs text-primary hover:underline" onClick={() => setShowAll(true)}>
          Show all {rows.length}
        </button>
      )}
    </section>
  );
}
