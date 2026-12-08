import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ArrowLeft, Check, ChevronRight, FolderKanban, List, MapPin, MapPinOff, Pencil, Users, Wrench, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { InstrumentStatusBadge, PROJECT_STATUS, ProjectStatusBadge } from "@/components/common/StatusBadges";
import { CalibrationLine, calibrationState } from "@/features/instruments/CalibrationLine";
import { findCity, findCountry, DEFAULT_COUNTRY, suggestCity, type PlaceMatch } from "@/domain/places";
import { useSetProjectLocation } from "@/hooks/mutations";
import { cn } from "@/lib/utils";
import { formatPct } from "@/lib/format";
import type { Employee, Instrument, Project, ProjectAssignment, ProjectStatus } from "@/types/models";

/** Pin colour for each status, from the theme so every style and light/dark/sunlight mode colours it its own way. */
const STATUS_COLOR: Record<ProjectStatus, string> = {
  active: "var(--color-info)",
  on_hold: "var(--color-warning)",
  planning: "var(--color-muted-foreground)",
  completed: "var(--color-success)",
  archived: "var(--color-input)",
};
/** When a city has projects in several states, its pin takes the colour of the one that needs attention most. */
const PRIORITY: ProjectStatus[] = ["active", "on_hold", "planning", "completed", "archived"];

interface CityGroup {
  key: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  projects: Project[];
  status: ProjectStatus;
}

function groupByCity(projects: Project[]): { groups: CityGroup[]; unplaced: Project[] } {
  const byKey = new Map<string, CityGroup>();
  const unplaced: Project[] = [];
  for (const p of projects) {
    const place = findCity(p.country, p.state, p.city);
    if (!place || !p.state) {
      unplaced.push(p);
      continue;
    }
    const key = `${p.country}|${p.state}|${place.name}`;
    const g = byKey.get(key) ?? { key, city: place.name, state: p.state, lat: place.lat, lng: place.lng, projects: [], status: p.status };
    g.projects.push(p);
    if (PRIORITY.indexOf(p.status) < PRIORITY.indexOf(g.status)) g.status = p.status;
    byKey.set(key, g);
  }
  for (const g of byKey.values()) g.projects.sort((a, b) => PRIORITY.indexOf(a.status) - PRIORITY.indexOf(b.status) || a.name.localeCompare(b.name));
  return { groups: [...byKey.values()], unplaced };
}

function pinIcon(g: CityGroup, selected: boolean) {
  const n = g.projects.length;
  const size = (n > 1 ? 34 : 26) + (selected ? 6 : 0);
  return L.divIcon({
    className: selected ? "pms-pin-wrap pms-pin-selected" : "pms-pin-wrap",
    html: `<span class="pms-pin" style="--pin:${STATUS_COLOR[g.status]};width:${size}px;height:${size}px">${n > 1 ? n : ""}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function ProjectMap({
  projects,
  assignments,
  progressOf,
  canEdit,
  onPickCity,
  instruments,
  employeeById,
  variant = "page",
}: {
  /** The projects to show, already scoped to the user and filtered by the page. */
  projects: Project[];
  /** Everyone's assignments; only open ones on these projects are counted. */
  assignments: ProjectAssignment[];
  progressOf: (p: Project) => number;
  canEdit?: (p: Project) => boolean;
  /** Opens the project form so the user can pick a city by hand. Without it, projects with no city are only counted. */
  onPickCity?: (p: Project) => void;
  /**
   * Instruments the user may see. Those out on a project are shown under that project's city. Leave it out for
   * roles that can't view instruments, and the map shows no instruments at all.
   */
  instruments?: Instrument[];
  /** For "with <engineer>" on each instrument. */
  employeeById?: Map<string, Employee>;
  /** "dashboard": a shorter map, and projects without a city are summed up in one line with a link. */
  variant?: "page" | "dashboard";
}) {
  const { groups, unplaced } = useMemo(() => groupByCity(projects), [projects]);
  const people = useMemo(() => peopleByCity(groups, assignments), [groups, assignments]);
  const kit = useMemo(() => (instruments ? instrumentsByCity(groups, instruments) : null), [groups, instruments]);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  /** Fits the view to the pins; kept in a ref so a resize can call the latest one. */
  const fit = useRef<() => void>(() => {});
  /** Once the user drags the map or picks a city, resizes stop re-fitting the view under them. */
  const userMoved = useRef(false);
  const selected = groups.find((g) => g.key === selectedKey) ?? null;
  const panel = useRef<HTMLDivElement>(null);

  // Create the map once.
  useEffect(() => {
    if (!el.current) return;
    const country = findCountry(DEFAULT_COUNTRY)!;
    const m = L.map(el.current, { center: country.center, zoom: country.zoom, minZoom: 3, maxZoom: 15, zoomSnap: 0.5, scrollWheelZoom: false, worldCopyJump: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(m);
    // Scroll-wheel zoom only once the map has been clicked, so scrolling the page doesn't get stuck on the map.
    m.once("focus", () => m.scrollWheelZoom.enable());
    m.on("dragstart", () => (userMoved.current = true));
    // Where cities are close together (Mumbai and Navi Mumbai), names would overlap; show the busier one.
    m.on("zoomend moveend", () => hideOverlappingLabels(el.current));
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    // The map is measured when created; re-measure when its box changes (phone rotation, sidebar toggle).
    // Until the user moves it, the view is fitted again, because a map first drawn at its loading size fits wrongly.
    const ro = new ResizeObserver(() => {
      m.invalidateSize();
      if (!userMoved.current) fit.current();
    });
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);

  // Pins, redrawn when the projects or the picked city change. The view fits the pins only when the set of cities
  // changes, so a status change doesn't throw away the user's own zoom.
  const cityKeys = groups.map((g) => g.key).sort().join(";");
  const fittedFor = useRef<string | null>(null);
  useEffect(() => {
    const m = map.current;
    const lg = layer.current;
    if (!m || !lg) return;
    lg.clearLayers();
    // Removed labels fade out for a moment; the label pass only looks at this drawing's labels.
    const gen = ++labelGeneration;
    // Busiest cities first, so their names win where labels collide.
    const order = [...groups].sort((a, b) => (b.key === selectedKey ? 1 : 0) - (a.key === selectedKey ? 1 : 0) || b.projects.length - a.projects.length);
    for (const [rank, g] of order.entries()) {
      const n = g.projects.length;
      const crew = people.get(g.key)?.size ?? 0;
      const tools = kit?.get(g.key)?.length;
      const label = `${g.city}: ${n} project${n === 1 ? "" : "s"}, ${crew} ${crew === 1 ? "person" : "people"}${tools != null ? `, ${tools} instrument${tools === 1 ? "" : "s"}` : ""}`;
      const marker = L.marker([g.lat, g.lng], { icon: pinIcon(g, g.key === selectedKey), title: label, alt: label, riseOnHover: true, keyboard: true, zIndexOffset: g.key === selectedKey ? 1000 : 0 });
      marker.on("click", () => {
        userMoved.current = true;
        setSelectedKey(g.key);
        // On phones the details sit under the map; bring them into view.
        if (window.matchMedia("(max-width: 1023.98px)").matches) requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
      });
      // The city's name, always shown beside its pin (OpenStreetMap only labels some towns at each zoom).
      // Two candidates, right and left of the pin; hideOverlappingLabels keeps whichever fits.
      const radius = ((n > 1 ? 34 : 26) + (g.key === selectedKey ? 6 : 0)) / 2;
      for (const side of ["right", "left"] as const) {
        const tip = L.tooltip({
          permanent: true,
          direction: side,
          offset: [side === "right" ? radius + 2 : -radius - 2, 0],
          className: cn("pms-label", `pms-label-${side}`, g.key === selectedKey && "pms-label-selected"),
          // Rank and side, read back by hideOverlappingLabels (Leaflet doesn't keep the labels in the order added).
          pane: "tooltipPane",
          interactive: false,
        })
          .setLatLng([g.lat, g.lng])
          .setContent(`<span data-gen="${gen}" data-rank="${rank}" data-side="${side}">${escapeHtml(g.city)}</span>`);
        lg.addLayer(tip);
      }
      lg.addLayer(marker);
    }
    fit.current = () => {
      if (groups.length === 1) m.setView([groups[0].lat, groups[0].lng], 10);
      else if (groups.length > 1) m.fitBounds(L.latLngBounds(groups.map((g) => [g.lat, g.lng])), { padding: [Math.min(110, m.getSize().x / 4), 48], maxZoom: 10 });
    };
    if (fittedFor.current !== cityKeys) {
      fittedFor.current = cityKeys;
      userMoved.current = false;
      m.invalidateSize();
      fit.current();
    }
    // After Leaflet has positioned the new labels.
    const t = window.setTimeout(() => hideOverlappingLabels(el.current), 60);
    if (selectedKey && !groups.some((g) => g.key === selectedKey)) setSelectedKey(null);
    return () => window.clearTimeout(t);
  }, [groups, cityKeys, selectedKey, people, kit]);

  const counts = useMemo(() => {
    const c = new Map<ProjectStatus, number>();
    for (const g of groups) for (const p of g.projects) c.set(p.status, (c.get(p.status) ?? 0) + 1);
    return c;
  }, [groups]);
  const everyone = useMemo(() => new Set([...people.values()].flatMap((s) => [...s.keys()])).size, [people]);
  const dash = variant === "dashboard";

  return (
    <div className="space-y-4">
      <div className={cn("grid grid-cols-[minmax(0,1fr)] overflow-hidden lg:grid-cols-[minmax(0,1fr)_380px]", dash ? "" : "rounded-xl border bg-surface")} data-slot={dash ? undefined : "card"}>
        <div className="min-w-0">
          {/* isolate: Leaflet's layers use z-index up to 1000; keep them under the app's sticky header and dialogs. */}
          <div
            ref={el}
            className={cn("pms-map relative isolate z-0 w-full", dash ? "h-80 sm:h-96 lg:h-[460px]" : "h-[55vh] min-h-80 lg:h-[600px]")}
            role="region"
            aria-label="Map of project locations"
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t px-4 py-2.5 text-xs text-muted-foreground">
            {PRIORITY.filter((s) => counts.get(s)).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />
                {PROJECT_STATUS[s].label} <span className="tabular text-foreground">{counts.get(s)}</span>
              </span>
            ))}
            <span className="sm:ml-auto">A number on a pin is how many projects are in that city</span>
          </div>
        </div>
        <div ref={panel} className="min-w-0 scroll-mt-20 border-t lg:border-t-0 lg:border-l">
          {selected ? (
            <CityDetails
              key={selected.key}
              group={selected}
              assignments={assignments}
              people={people.get(selected.key) ?? new Map()}
              everyone={everyone}
              progressOf={progressOf}
              instruments={kit ? kit.get(selected.key) ?? [] : null}
              employeeById={employeeById}
              onBack={() => setSelectedKey(null)}
              tall={!dash}
            />
          ) : (
            <CityList groups={groups} people={people} kit={kit} everyone={everyone} onPick={(k) => { userMoved.current = true; setSelectedKey(k); }} tall={!dash} />
          )}
        </div>
      </div>

      {unplaced.length > 0 &&
        (onPickCity && canEdit ? (
          <UnplacedList projects={unplaced} canEdit={canEdit} onPickCity={onPickCity} />
        ) : (
          <p className={cn("flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground", dash ? "px-4 pb-3" : "px-1")}>
            <MapPinOff className="size-3.5" /> {unplaced.length} project{unplaced.length === 1 ? " has" : "s have"} no city yet, so {unplaced.length === 1 ? "it isn't" : "they aren't"} on the map.
            <Link to="/projects?view=map" className="font-medium text-primary hover:underline">Set cities</Link>
          </p>
        ))}
    </div>
  );
}

let labelGeneration = 0;
const escapeHtml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * Shows each city's name on the side of its pin where it fits: inside the map and not over another name or pin.
 * Labels come in right/left pairs, busiest city first; a name that fits on neither side is hidden (it is still in
 * the city list and on the pin's hover text).
 */
function hideOverlappingLabels(container: HTMLElement | null) {
  if (!container) return;
  const frame = container.getBoundingClientRect();
  const shown: DOMRect[] = [];
  const pins = [...container.querySelectorAll<HTMLElement>(".leaflet-marker-icon")].map((e) => e.getBoundingClientRect());
  const byRank = new Map<number, HTMLElement[]>();
  for (const span of container.querySelectorAll<HTMLElement>(`.pms-label [data-gen="${labelGeneration}"]`)) {
    const label = span.closest<HTMLElement>(".pms-label")!;
    const rank = Number(span.dataset.rank);
    const pair = byRank.get(rank) ?? [];
    if (span.dataset.side === "right") pair.unshift(label);
    else pair.push(label);
    byRank.set(rank, pair);
  }
  for (const [, pair] of [...byRank].sort((a, b) => a[0] - b[0])) {
    const selected = pair[0].classList.contains("pms-label-selected");
    let placed = false;
    for (const label of pair) {
      label.style.visibility = "hidden";
      if (placed) continue;
      const box = label.getBoundingClientRect();
      const hits = (b: DOMRect) => box.left < b.right - 1 && box.right > b.left + 1 && box.top < b.bottom - 1 && box.bottom > b.top + 1;
      const inside = box.left >= frame.left && box.right <= frame.right && box.top >= frame.top && box.bottom <= frame.bottom;
      if (inside && (selected || (!shown.some(hits) && !pins.some(hits)))) {
        label.style.visibility = "";
        shown.push(box);
        placed = true;
      }
    }
  }
}

/** Open assignments per city: employee id -> their role there. A person on two projects in one city counts once. */
function peopleByCity(groups: CityGroup[], assignments: ProjectAssignment[]) {
  const cityOf = new Map<string, string>();
  for (const g of groups) for (const p of g.projects) cityOf.set(p.id, g.key);
  const out = new Map<string, Map<string, ProjectAssignment["role"]>>();
  for (const g of groups) out.set(g.key, new Map());
  for (const a of assignments) {
    const key = cityOf.get(a.projectId);
    if (!key || a.endDate) continue;
    const m = out.get(key)!;
    if (!m.has(a.employeeId)) m.set(a.employeeId, a.role);
  }
  return out;
}

/** Open assignees per project, for the project rows. */
function crewOf(projectId: string, assignments: ProjectAssignment[]) {
  return new Set(assignments.filter((a) => a.projectId === projectId && !a.endDate).map((a) => a.employeeId)).size;
}

/**
 * Instruments out on each city's projects, calibration overdue first, then due soon, then by name.
 * An instrument counts as at a site when it is assigned to one of that city's projects; ones in a store are not
 * on the map, because a store location is free text and has no city.
 */
function instrumentsByCity(groups: CityGroup[], instruments: Instrument[]) {
  const cityOf = new Map<string, string>();
  for (const g of groups) for (const p of g.projects) cityOf.set(p.id, g.key);
  const out = new Map<string, Instrument[]>();
  for (const g of groups) out.set(g.key, []);
  for (const i of instruments) {
    const key = i.assignedProjectId ? cityOf.get(i.assignedProjectId) : undefined;
    if (key && i.status !== "retired") out.get(key)!.push(i);
  }
  const rank = { overdue: 0, soon: 1, ok: 2, none: 2 } as const;
  for (const list of out.values()) list.sort((a, b) => rank[calibrationState(a)] - rank[calibrationState(b)] || a.name.localeCompare(b.name));
  return out;
}

/** A ring showing what share of everyone on projects works in this city, with the head count in the middle. */
export function PeopleRing({ value, total, size = 112 }: { value: number; total: number; size?: number }) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const share = total > 0 ? value / total : 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-muted)" strokeWidth={stroke} />
        {share > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${Math.max(share * c, 0.001)} ${c}`}
            className="transition-[stroke-dasharray] duration-500"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span data-slot="metric" className="text-2xl leading-none font-semibold tabular text-foreground">{value}</span>
        <span className="mt-0.5 text-[11px] text-muted-foreground">{value === 1 ? "person" : "people"}</span>
      </div>
    </div>
  );
}

const ROLE_ORDER: ProjectAssignment["role"][] = ["Lead Engineer", "Site Engineer", "Supervisor", "Technician"];
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function CityDetails({
  group,
  assignments,
  people,
  everyone,
  progressOf,
  instruments,
  employeeById,
  onBack,
  tall,
}: {
  group: CityGroup;
  assignments: ProjectAssignment[];
  people: Map<string, ProjectAssignment["role"]>;
  everyone: number;
  progressOf: (p: Project) => number;
  /** null when the user can't view instruments: no Instruments switch then. */
  instruments: Instrument[] | null;
  employeeById?: Map<string, Employee>;
  onBack: () => void;
  tall: boolean;
}) {
  const navigate = useNavigate();
  const [show, setShow] = useState<"projects" | "instruments">("projects");
  const view = instruments ? show : "projects";
  const roles = ROLE_ORDER.map((r) => [r, [...people.values()].filter((x) => x === r).length] as const).filter(([, n]) => n > 0);
  const share = everyone ? (people.size / everyone) * 100 : 0;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-2 px-4 pt-3">
        <div className="min-w-0">
          <button type="button" onClick={onBack} className="mb-1 inline-flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3" /> All cities
          </button>
          <h3 className="flex items-center gap-1.5 text-base font-semibold text-foreground">
            <MapPin className="size-4 text-primary" /> {group.city}
          </h3>
          <p className="text-xs text-muted-foreground">{group.state} · {plural(group.projects.length, "project")}</p>
        </div>
        <button type="button" onClick={onBack} aria-label="Close city" className="cursor-pointer rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
          <X className="size-4" />
        </button>
      </div>

      <div className="mx-4 mt-3 flex items-center gap-4 rounded-xl bg-muted/60 p-3">
        <PeopleRing value={people.size} total={everyone} />
        <div className="min-w-0 text-sm">
          <p className="font-medium text-foreground">Working here now</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {people.size} of {everyone} people on projects ({formatPct(share, 0)})
          </p>
          {roles.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
              {roles.map(([r, n]) => (
                <li key={r}><span className="tabular font-medium text-foreground">{n}</span> {r}{n === 1 ? "" : "s"}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {instruments && (
        <div role="tablist" aria-label="Show in this city" className="mx-4 mt-3 grid grid-cols-2 gap-1 rounded-lg bg-muted/60 p-1">
          {([
            ["projects", FolderKanban, "Projects", group.projects.length],
            ["instruments", Wrench, "Instruments", instruments.length],
          ] as const).map(([k, Icon, label, n]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={view === k}
              onClick={() => setShow(k)}
              className={cn(
                "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                view === k ? "bg-surface text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" /> {label} <span className="tabular text-muted-foreground">{n}</span>
            </button>
          ))}
        </div>
      )}

      {view === "projects" ? (
      <ul className={cn("mt-3 flex-1 space-y-2 overflow-y-auto px-4", tall ? "lg:max-h-[330px]" : "lg:max-h-[190px]")}>
        {group.projects.map((p) => {
          const pr = progressOf(p) * 100;
          const crew = crewOf(p.id, assignments);
          return (
            <li key={p.id}>
              <Link to={`/projects/${p.id}`} className="block rounded-lg border bg-surface p-2.5 transition-colors hover:bg-muted">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm leading-snug font-medium text-foreground">{p.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{p.clientName}</p>
                  </div>
                  <ProjectStatusBadge status={p.status} />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Progress value={pr} tone={pr >= 100 ? "success" : "primary"} />
                  <span className="w-9 shrink-0 text-right text-xs tabular">{formatPct(pr, 0)}</span>
                </div>
                <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <Users className="size-3" /> {crew ? `${crew} on site team` : "No one assigned"}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>

      ) : (
        <SiteInstruments instruments={instruments ?? []} projects={group.projects} employeeById={employeeById} tall={tall} />
      )}

      <div className="p-4">
        {view === "projects" ? (
          <Button variant="outline" className="w-full" onClick={() => navigate(`/projects?city=${encodeURIComponent(group.city)}`)}>
            <List /> Open these {plural(group.projects.length, "project")} in the list
          </Button>
        ) : (
          <Button
            variant="outline"
            className="w-full"
            // One project: the Instruments list filtered to it. Several: the whole list, as it has no city filter.
            onClick={() => navigate(group.projects.length === 1 ? `/instruments?project=${group.projects[0].id}` : "/instruments")}
          >
            <Wrench /> Open the Instruments list
          </Button>
        )}
      </div>
    </div>
  );
}

/** Instruments out on this city's projects, with where they are, who has them and when calibration is due. */
function SiteInstruments({ instruments, projects, employeeById, tall }: { instruments: Instrument[]; projects: Project[]; employeeById?: Map<string, Employee>; tall: boolean }) {
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const overdue = instruments.filter((i) => calibrationState(i) === "overdue").length;
  const soon = instruments.filter((i) => calibrationState(i) === "soon").length;
  if (instruments.length === 0)
    return (
      <div className="mx-4 mt-3 flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center">
        <Wrench className="size-5 text-muted-foreground" />
        <p className="mt-2 text-sm font-medium text-foreground">No instruments here</p>
        <p className="mt-0.5 text-xs text-muted-foreground">None of this city's projects has an instrument assigned right now.</p>
      </div>
    );
  return (
    <>
      <p className="mx-4 mt-3 text-xs text-muted-foreground">
        {plural(instruments.length, "instrument")} on site
        {overdue > 0 && <span className="font-medium text-danger"> · {overdue} calibration overdue</span>}
        {soon > 0 && <span className="font-medium text-warning"> · {soon} due within 30 days</span>}
      </p>
      <ul className={cn("mt-2 flex-1 space-y-2 overflow-y-auto px-4", tall ? "lg:max-h-[330px]" : "lg:max-h-[190px]")}>
        {instruments.map((i) => {
          const p = i.assignedProjectId ? projectById.get(i.assignedProjectId) : undefined;
          const holder = i.assignedEngineerId ? employeeById?.get(i.assignedEngineerId)?.name : undefined;
          // The project is only worth naming when the city has more than one.
          const where = projects.length > 1 ? p?.name : undefined;
          return (
            <li key={i.id}>
              <Link to={p ? `/projects/${p.id}?tab=instruments` : "/instruments"} className="block rounded-lg border bg-surface p-2.5 transition-colors hover:bg-muted">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm leading-snug font-medium text-foreground">{i.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{i.code} · {i.category}</p>
                  </div>
                  <InstrumentStatusBadge status={i.status} />
                </div>
                {(where || holder) && (
                  <p className="mt-1.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                    <Users className="size-3 shrink-0" />
                    <span className="truncate">{[holder ? `With ${holder}` : null, where].filter(Boolean).join(" · ")}</span>
                  </p>
                )}
                <CalibrationLine instrument={i} />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Before a pin is picked: every city, busiest first, so the panel is useful without touching the map. */
function CityList({
  groups,
  people,
  kit,
  everyone,
  onPick,
  tall,
}: {
  groups: CityGroup[];
  people: Map<string, Map<string, ProjectAssignment["role"]>>;
  /** Instruments per city, or null when the user can't view instruments. */
  kit: Map<string, Instrument[]> | null;
  everyone: number;
  onPick: (key: string) => void;
  tall: boolean;
}) {
  const rows = [...groups].sort((a, b) => (people.get(b.key)?.size ?? 0) - (people.get(a.key)?.size ?? 0) || b.projects.length - a.projects.length || a.city.localeCompare(b.city));
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-3">
        <h3 className="text-sm font-semibold text-foreground">Cities</h3>
        <p className="text-xs text-muted-foreground">
          {groups.length} {groups.length === 1 ? "city" : "cities"} · {everyone} {everyone === 1 ? "person" : "people"} on projects. Tap a city or a pin for its projects{kit ? " and instruments" : ""}.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">No projects with a city yet.</p>
      ) : (
        <ul className={cn("mt-2 flex-1 overflow-y-auto px-2 pb-2", tall ? "lg:max-h-[560px]" : "lg:max-h-[420px]")}>
          {rows.map((g) => {
            const n = people.get(g.key)?.size ?? 0;
            return (
              <li key={g.key}>
                <button type="button" onClick={() => onPick(g.key)} className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: STATUS_COLOR[g.status] }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{g.city}</span>
                    <span className="block text-xs text-muted-foreground">
                      {plural(g.projects.length, "project")}
                      {kit && <> · {plural(kit.get(g.key)?.length ?? 0, "instrument")}</>}
                    </span>
                  </span>
                  <span className="w-24 shrink-0">
                    <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                      <Users className="size-3" /> <span className="tabular font-medium text-foreground">{n}</span>
                    </span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${everyone ? (n / everyone) * 100 : 0}%` }} />
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Projects that can't go on the map yet: older ones whose site was typed before cities were picked from a list.
 * Where the old text names a known city, it is offered for the user to confirm; nothing is changed on its own.
 */
function UnplacedList({ projects, canEdit, onPickCity }: { projects: Project[]; canEdit: (p: Project) => boolean; onPickCity: (p: Project) => void }) {
  const setLocation = useSetProjectLocation();
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const rows = projects.map((p) => ({ p, guess: suggestCity(p.site), editable: canEdit(p) }));
  const confirmable = rows.filter((r) => r.guess && r.editable);

  const confirm = async (items: Array<{ p: Project; guess: PlaceMatch | null }>) => {
    setBusy((b) => new Set([...b, ...items.map((i) => i.p.id)]));
    let done = 0;
    for (const { p, guess } of items) {
      if (!guess) continue;
      try {
        await setLocation.mutateAsync({ id: p.id, location: { country: guess.country, state: guess.state, city: guess.city } });
        done++;
      } catch {
        // The mutation hook already shows the error.
      }
    }
    setBusy((b) => new Set([...b].filter((id) => !items.some((i) => i.p.id === id))));
    if (done) toast.success(done === 1 ? "City saved" : `${done} cities saved`, { description: done === 1 ? `${items[0].p.name} is now on the map.` : "Those projects are now on the map." });
  };

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <MapPinOff className="size-4 text-muted-foreground" /> Not on the map yet · {projects.length}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            These projects have no city picked. Where the old site text names a city, it is suggested below. Nothing is changed until you confirm.
          </p>
        </div>
        {confirmable.length > 1 && (
          <Button size="sm" variant="outline" onClick={() => void confirm(confirmable)} disabled={busy.size > 0}>
            <Check /> Confirm all {confirmable.length} suggestions
          </Button>
        )}
      </div>
      <ul className="mt-3 divide-y">
        {rows.map(({ p, guess, editable }) => (
          <li key={p.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <Link to={`/projects/${p.id}`} className="text-sm font-medium text-foreground hover:underline">
                {p.name}
              </Link>
              <p className="text-xs text-muted-foreground">
                Site: “{p.site}”
                {" · "}
                {guess ? (
                  <span className="text-foreground">
                    Suggested <b className="font-medium">{guess.city}, {guess.state}</b>
                    {guess.matched !== guess.city && <span className="text-muted-foreground"> (from “{guess.matched}”)</span>}
                  </span>
                ) : (
                  <span>Location not set</span>
                )}
              </p>
            </div>
            {editable && (
              <div className="flex shrink-0 gap-2">
                {guess && (
                  <Button size="sm" onClick={() => void confirm([{ p, guess }])} loading={busy.has(p.id)} disabled={busy.has(p.id)}>
                    <Check /> Confirm {guess.city}
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => onPickCity(p)}>
                  <Pencil /> {guess ? "Pick another" : "Pick city"}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
