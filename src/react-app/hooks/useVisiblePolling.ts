import { useEffect, useRef, useState } from 'react';

interface UseVisiblePollingOptions {
  /**
   * One background refresh. Resolve = success, throw = failure. Receives `isCurrent()`: call it before applying results,
   * it turns false when the page reloaded (enabled / resetKey changed) or unmounted while the request was in flight.
   */
  tick: (isCurrent: () => boolean) => Promise<void>;
  /** false = no polling (e.g. while the initial load runs) */
  enabled: boolean;
  /** Changing it (e.g. the page's reloadKey) restarts polling and discards any in-flight tick */
  resetKey?: number;
  /** Base interval (default 30s). After consecutive failures it backs off: base, 2×, 4×, then maxIntervalMs */
  intervalMs?: number;
  maxIntervalMs?: number;
  /** Consecutive failures before `showFailureNotice` turns true (default 3) */
  failureThreshold?: number;
}

interface UseVisiblePollingResult {
  /** true after `failureThreshold` consecutive failed ticks; false again after the first success */
  showFailureNotice: boolean;
  /** Time of the last successful tick (or when polling started), for the "last updated" note */
  lastUpdatedAt: Date | null;
}

/**
 * Background polling that never shows a spinner or wipes data:
 * - chained setTimeout (not setInterval), so ticks never overlap (`inFlight` guard) and back-off is simple
 * - paused while the tab is hidden, and refreshes immediately when it becomes visible again
 * - everything is cleaned up on unmount
 */
export function useVisiblePolling({
  tick,
  enabled,
  resetKey = 0,
  intervalMs = 30_000,
  maxIntervalMs = 300_000,
  failureThreshold = 3,
}: UseVisiblePollingOptions): UseVisiblePollingResult {
  const [failureCount, setFailureCount] = useState(0);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const tickRef = useRef(tick);
  tickRef.current = tick;
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;
    const steps = [intervalMs, intervalMs * 2, intervalMs * 4, maxIntervalMs];
    const isHidden = () => document.visibilityState === 'hidden';
    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    setFailureCount(0);
    setLastUpdatedAt(new Date());

    const schedule = () => {
      clearTimer();
      // Hidden tab: stay paused, the visibilitychange handler resumes
      if (cancelled || isHidden()) return;
      timer = setTimeout(run, Math.min(steps[Math.min(failures, steps.length - 1)], maxIntervalMs));
    };

    async function run() {
      timer = null;
      if (cancelled || isHidden()) return;
      // A previous request is still running: never overlap, try again later
      if (inFlightRef.current) {
        schedule();
        return;
      }
      inFlightRef.current = true;
      try {
        await tickRef.current(() => !cancelled);
        failures = 0;
        if (!cancelled) {
          setFailureCount(0);
          setLastUpdatedAt(new Date());
        }
      } catch {
        // Background failures are silent: the data on screen stays, only the back-off grows
        failures += 1;
        if (!cancelled) setFailureCount(failures);
      } finally {
        inFlightRef.current = false;
        schedule();
      }
    }

    const onVisibilityChange = () => {
      if (isHidden()) {
        clearTimer();
      } else {
        clearTimer();
        void run();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    schedule();

    return () => {
      cancelled = true;
      clearTimer();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled, resetKey, intervalMs, maxIntervalMs]);

  return { showFailureNotice: failureCount >= failureThreshold, lastUpdatedAt };
}
