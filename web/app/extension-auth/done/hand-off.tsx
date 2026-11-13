"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { PRODUCT_NAME } from "@/lib/brand";
import { EXTENSION_ORIGIN } from "@/lib/extension-origin";

const EXTENSION_ID = EXTENSION_ORIGIN.replace("chrome-extension://", "");

type ChromeRuntime = {
  sendMessage: (
    extensionId: string,
    message: { type: "CLERK_TICKET"; ticket: string },
    callback: () => void,
  ) => void;
  lastError?: { message?: string };
};

export function HandOffToExtension() {
  const { isLoaded, isSignedIn } = useAuth();
  const [message, setMessage] = useState("Finishing Google sign-in…");

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setMessage("Google did not finish. Go back and try Continue with Google again.");
      return;
    }

    let cancelled = false;
    void (async () => {
      const response = await fetch("/api/extension-ticket", { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as {
        ticket?: string;
        error?: string;
      };
      if (cancelled) return;
      if (!response.ok || !data.ticket) {
        setMessage(data.error ?? `Could not hand this sign-in to ${PRODUCT_NAME}.`);
        return;
      }

      const runtime = (globalThis as { chrome?: { runtime?: ChromeRuntime } }).chrome?.runtime;
      if (!runtime?.sendMessage) {
        setMessage(
          `Open this page in the Chrome window where ${PRODUCT_NAME} is installed.`,
        );
        return;
      }

      runtime.sendMessage(
        EXTENSION_ID,
        { type: "CLERK_TICKET", ticket: data.ticket },
        () => {
          if (cancelled) return;
          const error = runtime.lastError?.message;
          setMessage(
            error
              ? `Could not reach the ${PRODUCT_NAME} extension from this tab. Reload it on chrome://extensions (must be 0.7.19 or newer), then click Continue with Google again.`
              : `Signed in. Close this tab and open the ${PRODUCT_NAME} popup.`,
          );
        },
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn]);

  return <p className="lead">{message}</p>;
}
