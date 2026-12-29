/** Thin wrappers so Game.ts can fire the 15 canonical analytics events with non-PII props. */
import { trackEvent, type AnalyticsEventName } from "../telemetry/analytics";

export function trackLifecycle(
  name: AnalyticsEventName,
  props: Record<string, string | number | boolean> = {},
): void {
  trackEvent(name, props);
}
