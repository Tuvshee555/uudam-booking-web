"use client";

import { useEffect } from "react";
import { focusManager } from "@tanstack/react-query";

const IDLE_MS = 5 * 60_000;
const INPUT = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;

/**
 * An admin page left open on a desk asked the database for news every minute, day and night, and
 * so kept it awake (and billed). After five minutes without a touch the page counts as out of
 * focus: every timer pauses. The first touch counts as coming back, and everything that refreshes
 * on focus is read again at once.
 */
export function usePauseWhenIdle() {
  useEffect(() => {
    let timer = 0;
    let idle = false;
    const sleep = () => {
      idle = true;
      focusManager.setFocused(false);
    };
    const wake = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(sleep, IDLE_MS);
      if (!idle) return;
      idle = false;
      focusManager.setFocused(undefined);
    };
    const onVisibility = () => { if (document.visibilityState === "visible") wake(); };
    wake();
    for (const name of INPUT) window.addEventListener(name, wake, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      for (const name of INPUT) window.removeEventListener(name, wake);
      document.removeEventListener("visibilitychange", onVisibility);
      if (idle) focusManager.setFocused(undefined);
    };
  }, []);
}
