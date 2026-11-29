"use client";

import {
  createContext,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  usePathname,
  useRouter,
  useSearchParams,
  type ReadonlyURLSearchParams,
} from "next/navigation";

const SESSION_KEY = "lensistry:browse-search";

export const BrowseSearchSessionContext = createContext({ visit: 0, resetFilters: false });

function isBrowsePath(path: string) {
  return path === "/search" || path.startsWith("/search/");
}

function hasSearchFilter(searchParams: ReadonlyURLSearchParams) {
  if (searchParams.get("q") || Number(searchParams.get("page")) > 1) return true;
  const params = new URLSearchParams(window.location.search);
  return Boolean(params.get("q")) || Number(params.get("page")) > 1;
}

function readStoredState(): "browsing" | "reset" | null {
  try {
    const value = window.sessionStorage.getItem(SESSION_KEY);
    return value === "browsing" || value === "reset" ? value : null;
  } catch {
    return null;
  }
}

function writeStoredState(state: "browsing" | "reset") {
  try {
    window.sessionStorage.setItem(SESSION_KEY, state);
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
}

function cameFromBrowseSearch() {
  try {
    if (!document.referrer) return false;
    const referrer = new URL(document.referrer);
    return referrer.origin === window.location.origin && isBrowsePath(referrer.pathname);
  } catch {
    return false;
  }
}

function BrowseSearchNavigation({
  onLeave,
  resetFilters,
  onResetFilters,
}: {
  onLeave: () => void;
  resetFilters: boolean;
  onResetFilters: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const wasBrowsing = useRef(false);

  useLayoutEffect(() => {
    const browsing = isBrowsePath(pathname);
    const stored = readStoredState();

    if (!browsing) {
      if (
        wasBrowsing.current ||
        stored === "browsing" ||
        (stored === null && cameFromBrowseSearch())
      ) {
        writeStoredState("reset");
        if (!resetFilters || wasBrowsing.current) onLeave();
      }
      wasBrowsing.current = false;
      return;
    }

    wasBrowsing.current = true;
    const shouldReset = resetFilters || stored === "reset";

    if (pathname !== "/search") {
      if (!shouldReset) writeStoredState("browsing");
      return;
    }

    if (!shouldReset) {
      writeStoredState("browsing");
      return;
    }

    if (hasSearchFilter(searchParams)) {
      if (!resetFilters) onLeave();
    } else {
      writeStoredState("browsing");
      onResetFilters();
    }
  }, [pathname, searchParams, onLeave, resetFilters, onResetFilters]);

  useEffect(() => {
    if (pathname !== "/search") return;
    if (!resetFilters && readStoredState() !== "reset") return;
    if (hasSearchFilter(searchParams)) {
      router.replace("/search");
    }
  }, [pathname, searchParams, router, resetFilters]);

  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (!event.persisted) return;
      if (readStoredState() === "reset" && window.location.pathname === "/search") {
        onLeave();
      }
    }
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [onLeave]);

  return null;
}

export function BrowseSearchSessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState({ visit: 0, resetFilters: false });
  useLayoutEffect(() => {
    if (isBrowsePath(window.location.pathname) && readStoredState() !== "reset") {
      writeStoredState("browsing");
    }
  }, []);
  const endVisit = useCallback(
    () => setSession((current) => ({ visit: current.visit + 1, resetFilters: true })),
    [],
  );
  const resetFilters = useCallback(
    () =>
      setSession((current) =>
        current.resetFilters ? { ...current, resetFilters: false } : current,
      ),
    [],
  );

  return (
    <BrowseSearchSessionContext value={session}>
      <Suspense fallback={null}>
        <BrowseSearchNavigation
          onLeave={endVisit}
          resetFilters={session.resetFilters}
          onResetFilters={resetFilters}
        />
      </Suspense>
      {children}
    </BrowseSearchSessionContext>
  );
}
