"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Heartbeats arrive about every 10 seconds. Refresh the roster a little slower than that. */
export function LiveRefresh() {
  const router = useRouter();

  useEffect(() => {
    const id = window.setInterval(() => {
      router.refresh();
    }, 15_000);
    return () => window.clearInterval(id);
  }, [router]);

  return null;
}
