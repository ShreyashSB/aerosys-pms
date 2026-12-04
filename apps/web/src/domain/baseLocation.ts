/**
 * An employee's base location: Country / State / City from the same list as projects (places.ts), so DA compares
 * an employee's city with a project's city exactly, with no typos in between.
 *
 * A town that isn't in the built-in list can be added from the City dropdown. It is saved on that employee and then
 * offered to everyone else in the same state, so the next person picks it instead of typing it again.
 *
 * Older employees only have the free-text `baseLocation` ("Pune HO"). Until someone confirms a city for them, the app
 * suggests one from that text (and DA uses the suggestion, as it did before); when nothing matches, they are flagged.
 */
import type { Employee } from "@/types/models";
import { findState, suggestCity, type PlaceMatch } from "./places";

type Base = Pick<Employee, "baseCountry" | "baseState" | "baseCity" | "baseLocation">;

/** What to show for where someone is based: the picked city, or the old text until one is picked. */
export function baseLabel(e: Base | undefined): string {
  return e ? e.baseCity || e.baseLocation || "" : "";
}

/** For an older employee without a picked city: the city their old text names, or null. */
export function baseSuggestion(e: Base): PlaceMatch | null {
  return e.baseCity ? null : suggestCity(e.baseLocation);
}

/** Towns added from the dropdown for this state, i.e. saved base cities that aren't in the built-in list. */
export function addedCities(employees: Base[], country: string, state: string): string[] {
  const listed = new Set(findState(country, state)?.cities.map((c) => c.name.toLowerCase()) ?? []);
  const out = new Map<string, string>();
  for (const e of employees)
    if (e.baseCountry === country && e.baseState === state && e.baseCity && !listed.has(e.baseCity.toLowerCase()))
      out.set(e.baseCity.toLowerCase(), e.baseCity);
  return [...out.values()].sort((a, b) => a.localeCompare(b));
}

/**
 * The one agreed spelling of a typed city: a listed city or another name for it ("bombay" -> Mumbai), else a town
 * already added for someone in this state, else the typed text tidied up. The API does the same on save.
 */
export function canonicalCity(country: string, state: string, typed: string, employees: Base[]): string {
  const t = typed.trim().replace(/\s+/g, " ");
  const key = t.toLowerCase();
  const listed = findState(country, state)?.cities.find((c) => c.name.toLowerCase() === key || c.aliases?.some((a) => a.toLowerCase() === key));
  if (listed) return listed.name;
  return addedCities(employees, country, state).find((c) => c.toLowerCase() === key) ?? t;
}
