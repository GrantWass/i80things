"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isStale } from "@/lib/fresh";

const RETRY_MS = 4_000;
const TRIES = 4;

/**
 * Refresh a server-rendered conditions page while it is visible.
 *
 * The page cache can hand the first visitor in a while an old copy and only
 * then ask 511 again. Pass `checkedAt` so an old answer is labelled as old and
 * replaced within seconds, on arrival and when someone returns to the tab.
 */
export function AutoRefresh({
  checkedAt,
  intervalMs = 300_000,
}: {
  checkedAt?: string | null;
  intervalMs?: number;
}) {
  const router = useRouter();
  const [oldMinutes, setOldMinutes] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [router, intervalMs]);

  useEffect(() => {
    if (!checkedAt) return;
    let tries = 0;
    let timer: number | undefined;
    // Twice the interval: a page one refresh behind is normal, not old.
    const check = () => {
      window.clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      const old = isStale(checkedAt, Date.now(), 2 * intervalMs);
      setOldMinutes(old ? Math.round((Date.now() - Date.parse(checkedAt)) / 60_000) : 0);
      if (!old || tries >= TRIES) return;
      tries += 1;
      router.refresh();
      timer = window.setTimeout(check, RETRY_MS);
    };
    const back = () => {
      tries = 0;
      check();
    };
    timer = window.setTimeout(check, 0);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [router, checkedAt, intervalMs]);

  if (!oldMinutes || !checkedAt) return null;
  const age = oldMinutes < 90 ? `${oldMinutes} minutes` : `${Math.round(oldMinutes / 60)} hours`;
  return (
    <p role="status" className="bg-amber px-4 py-3 text-center text-sm font-semibold text-ink">
      This page was last checked {age} ago. Getting the latest. Until it changes, use{" "}
      <a href="https://511.nebraska.gov/" className="underline underline-offset-2">
        Nebraska 511
      </a>
      .
    </p>
  );
}
