import { useSyncExternalStore } from "react";
import { serverSlow } from "@/api/http";

/**
 * The same start-up screen that index.html paints before the app's code arrives (its styles live there, in the
 * "boot" classes), shown while the app loads its first page and checks who is signed in. Keeping one screen from
 * the first paint until the app is ready means a phone never shows a blank page in between.
 *
 * When the server is slow to answer (the free host waking up after a quiet spell), the message says so here, and
 * the floating ServerWakeNotice stays hidden so the same thing isn't said twice.
 */
export function StartupScreen({ message = "Opening the app…" }: { message?: string }) {
  const slow = useSyncExternalStore(serverSlow.subscribe, serverSlow.get);
  return (
    <div className="boot" role="status" aria-live="polite" data-boot>
      <img className="boot-logo" src="/aerosys-logo.png" alt="" aria-hidden />
      <p className="boot-name">AEROSYS</p>
      <div className="boot-spin" />
      <p className="boot-msg">
        {slow ? "Starting up the server. After a quiet spell this can take up to a minute." : message}
      </p>
    </div>
  );
}
