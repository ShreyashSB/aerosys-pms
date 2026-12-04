import { cn } from "@/lib/utils";

/**
 * The Aerosys HVAC company logo. The file is a local copy in public/ (never hotlinked). The artwork sits on white,
 * so it is shown on a small white rounded tile: that reads cleanly on every style and theme, light, dark and sunlight.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <img
      src="/aerosys-logo.png"
      alt=""
      aria-hidden
      draggable={false}
      className={cn("size-8 shrink-0 rounded-lg bg-white object-contain ring-1 ring-black/10", className)}
    />
  );
}

export function Logo({ collapsed, light }: { collapsed?: boolean; light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      {!collapsed && (
        <div className="leading-tight">
          <p className={cn("text-sm font-bold tracking-wide", light ? "text-white" : "text-foreground")}>AEROSYS HVAC</p>
          <p className={cn("text-[10px] uppercase tracking-wider", light ? "text-sidebar-foreground/70" : "text-muted-foreground")}>
            Projects & Operations
          </p>
        </div>
      )}
    </div>
  );
}
