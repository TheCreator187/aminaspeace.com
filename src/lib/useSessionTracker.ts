import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { logSessionActivity } from "./api";

/** Log page navigation to the active user session. */
export function useSessionTracker() {
  const loc = useLocation();

  useEffect(() => {
    const path = loc.pathname + loc.search;
    logSessionActivity("page_view", path, { title: document.title });
  }, [loc.pathname, loc.search]);
}
