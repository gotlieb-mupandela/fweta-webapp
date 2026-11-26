import { reportServerError } from "@/lib/monitoring/report";

/**
 * Send a notification after the money write has committed.
 * A failed email or inbox write is reported but never fails or undoes the action.
 */
export async function safeNotify(event: string, send: () => Promise<unknown>): Promise<void> {
  try {
    await send();
  } catch (error) {
    await reportServerError(error, { source: "notifications", event }).catch(() => {});
  }
}
