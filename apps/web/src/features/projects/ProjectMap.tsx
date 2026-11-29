import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ArrowRight, Check, MapPin, MapPinOff, Pencil } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { PROJECT_STATUS, ProjectStatusBadge } from "@/components/common/StatusBadges";
import { findCity, findCountry, DEFAULT_COUNTRY, suggestCity, type PlaceMatch } from "@/domain/places";
import { useSetProjectLocation } from "@/hooks/mutations";
import { formatPct } from "@/lib/format";
import type { Project, ProjectStatus } from "@/types/models";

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

function pinIcon(g: CityGroup) {
  const n = g.projects.length;
  const size = n > 1 ? 34 : 26;
  return L.divIcon({
    className: "pms-pin-wrap",
    html: `<span class="pms-pin" style="--pin:${STATUS_COLOR[g.status]};width:${size}px;height:${size}px">${n > 1 ? n : ""}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

export function ProjectMap({
  projects,
  progressOf,
  canEdit,
  onPickCity,
}: {
  /** The projects to show, already scoped to the user and filtered by the page. */
  projects: Project[];
  progressOf: (p: Project) => number;
  canEdit: (p: Project) => boolean;
  /** Opens the project form so the user can pick a city by hand. */
  onPickCity: (p: Project) => void;
}) {
  const { groups, unplaced } = useMemo(() => groupByCity(projects), [projects]);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const popup = useRef<L.Popup | null>(null);
  // Leaflet owns the popup; React draws into this element inside it, so the popup can use the app's badges and links.
  const [popupEl] = useState(() => document.createElement("div"));
  const [openKey, setOpenKey] = useState<string | null>(null);
  /** Fits the view to the pins; kept in a ref so a resize can call the latest one. */
  const fit = useRef<() => void>(() => {});
  /** Once the user drags the map or opens a pin, resizes stop re-fitting the view under them. */
  const userMoved = useRef(false);
  const open = groups.find((g) => g.key === openKey) ?? null;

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
    layer.current = L.layerGroup().addTo(m);
    popup.current = L.popup({ maxWidth: 320, minWidth: 240, autoPanPaddingTopLeft: [60, 16], autoPanPaddingBottomRight: [16, 16], className: "pms-popup" }).setContent(popupEl);
    m.on("popupclose", () => setOpenKey(null));
    m.on("dragstart popupopen", () => (userMoved.current = true));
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
  }, [popupEl]);

  // Pins, redrawn when the filtered projects change. The view fits the pins only when the set of cities changes,
  // so a status change doesn't throw away the user's own zoom.
  const cityKeys = groups.map((g) => g.key).sort().join(";");
  const fittedFor = useRef<string | null>(null);
  useEffect(() => {
    const m = map.current;
    const lg = layer.current;
    if (!m || !lg) return;
    lg.clearLayers();
    for (const g of groups) {
      const marker = L.marker([g.lat, g.lng], {
        icon: pinIcon(g),
        title: `${g.city}: ${g.projects.length} project${g.projects.length === 1 ? "" : "s"}`,
        alt: `${g.city}, ${g.projects.length} project${g.projects.length === 1 ? "" : "s"}`,
        riseOnHover: true,
        keyboard: true,
      });
      marker.on("click", () => {
        setOpenKey(g.key);
        // Narrow enough to fit on a phone, with room for the zoom buttons.
        const room = m.getSize().x - 100;
        Object.assign(popup.current!.options, { maxWidth: Math.min(320, room), minWidth: Math.min(240, room) });
        popup.current!.setLatLng([g.lat, g.lng]).openOn(m);
      });
      lg.addLayer(marker);
    }
    fit.current = () => {
      if (groups.length === 1) m.setView([groups[0].lat, groups[0].lng], 10);
      else if (groups.length > 1) m.fitBounds(L.latLngBounds(groups.map((g) => [g.lat, g.lng])), { padding: [48, 48], maxZoom: 10 });
    };
    if (fittedFor.current !== cityKeys) {
      fittedFor.current = cityKeys;
      userMoved.current = false;
      m.invalidateSize();
      fit.current();
    }
    if (openKey && !groups.some((g) => g.key === openKey)) m.closePopup();
  }, [groups, cityKeys]); // eslint-disable-line react-hooks/exhaustive-deps

  // The popup's size depends on what React drew into it; let Leaflet re-measure and keep it on screen.
  useEffect(() => {
    if (open) requestAnimationFrame(() => popup.current?.update());
  }, [open, progressOf]);

  const counts = useMemo(() => {
    const c = new Map<ProjectStatus, number>();
    for (const g of groups) for (const p of g.projects) c.set(p.status, (c.get(p.status) ?? 0) + 1);
    return c;
  }, [groups]);

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden p-0">
        {/* isolate: Leaflet's layers use z-index up to 1000; keep them under the app's sticky header and dialogs. */}
        <div ref={el} className="pms-map relative isolate z-0 h-[62vh] min-h-80 w-full lg:h-[600px]" role="region" aria-label="Map of project locations" />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t px-4 py-2.5 text-xs text-muted-foreground">
          {PRIORITY.filter((s) => counts.get(s)).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />
              {PROJECT_STATUS[s].label} <span className="tabular text-foreground">{counts.get(s)}</span>
            </span>
          ))}
          <span className="ml-auto">
            {groups.length} {groups.length === 1 ? "city" : "cities"} · a number on a pin is how many projects are there
          </span>
        </div>
      </Card>

      {unplaced.length > 0 && <UnplacedList projects={unplaced} canEdit={canEdit} onPickCity={onPickCity} />}

      {open && createPortal(<CityPopup group={open} progressOf={progressOf} />, popupEl)}
    </div>
  );
}

function CityPopup({ group, progressOf }: { group: CityGroup; progressOf: (p: Project) => number }) {
  return (
    <div className="text-foreground">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <MapPin className="size-3.5 text-muted-foreground" />
        {group.city}
        <span className="font-normal text-muted-foreground">· {group.state}</span>
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {group.projects.length} project{group.projects.length === 1 ? "" : "s"}
      </p>
      <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto pr-1">
        {group.projects.map((p) => {
          const pr = progressOf(p) * 100;
          return (
            <li key={p.id} className="rounded-lg border bg-surface p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm leading-snug font-medium">{p.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{p.clientName}</p>
                </div>
                <ProjectStatusBadge status={p.status} />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Progress value={pr} tone={pr >= 100 ? "success" : "primary"} />
                <span className="w-9 shrink-0 text-right text-xs tabular">{formatPct(pr, 0)}</span>
              </div>
              <Link to={`/projects/${p.id}`} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                View project <ArrowRight className="size-3" />
              </Link>
            </li>
          );
        })}
      </ul>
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
